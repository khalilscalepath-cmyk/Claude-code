from datetime import timedelta
from io import BytesIO

import qrcode
import qrcode.image.svg
from django import forms
from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db.models import Q
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone

from comms.models import Notification
from comms.notifications import NotificationService
from core.permissions import offerings_for, role_required

from .models import Assignment, AttendanceRecord, ClassSession, Course, CourseOffering, LibraryItem, Submission
from .warnings import standings


def offering_or_403(user, pk):
    off = get_object_or_404(CourseOffering.objects.select_related("course", "lecturer__user"), pk=pk)
    if not offerings_for(user).filter(pk=off.pk).exists():
        raise PermissionDenied
    return off


def week_bounds(offset=0):
    today = timezone.localdate() + timedelta(weeks=offset)
    start = today - timedelta(days=today.weekday())
    return start, start + timedelta(days=6)


# ---------------------------------------------------------------- courses
@login_required
def courses(request):
    offs = offerings_for(request.user).order_by("course__course_code")
    rows = []
    for off in offs:
        row = {"offering": off}
        if request.user.is_student:
            row["standing"] = standings(off, students=[request.user.student])[0]
        else:
            row["students"] = off.enrolments.count()
            row["flagged"] = sum(1 for s in standings(off) if s.flag != "clear")
        row["next_class"] = off.class_sessions.filter(starts_at__gte=timezone.now()).exclude(status="cancelled").first()
        rows.append(row)
    return render(request, "academics/courses.html", {"rows": rows})


@login_required
def course_detail(request, pk):
    off = offering_or_403(request.user, pk)
    ctx = {
        "off": off,
        "announcements": off.announcements.select_related("author")[:5],
        "assignments": off.assignments.all(),
        "materials": off.documents.filter(source_type="course_material"),
        "upcoming_classes": off.class_sessions.filter(ends_at__gte=timezone.now())[:6],
    }
    if request.user.is_student:
        me = request.user.student
        ctx["standing"] = standings(off, students=[me])[0]
        ctx["my_submissions"] = {s.assignment_id: s for s in Submission.objects.filter(student=me, assignment__offering=off)}
        ctx["my_scores"] = off.enrolments.get(student=me).scores.all()
    else:
        ctx["class_list"] = sorted(standings(off), key=lambda s: s.student.matric_no)
    return render(request, "academics/course_detail.html", ctx)


# ---------------------------------------------------------------- timetable
@login_required
def timetable(request):
    try:
        offset = int(request.GET.get("week", 0))
    except ValueError:
        offset = 0
    start, end = week_bounds(offset)
    sessions = list(
        ClassSession.objects.filter(offering__in=offerings_for(request.user), starts_at__date__gte=start, starts_at__date__lte=end)
        .select_related("offering__course")
        .order_by("starts_at")
    )
    days = []
    for i in range(6):  # Monday to Saturday; Saturday shows only if something is on
        day = start + timedelta(days=i)
        items = [s for s in sessions if timezone.localtime(s.starts_at).date() == day]
        if items or i < 5:
            days.append({"date": day, "sessions": items, "today": day == timezone.localdate()})
    return render(request, "academics/timetable.html", {"days": days, "start": start, "end": end, "offset": offset})


class ClassChangeForm(forms.ModelForm):
    class Meta:
        model = ClassSession
        fields = ["mode", "venue", "meeting_link", "status"]
        labels = {"meeting_link": "Meeting link (left empty, a Jitsi room is made for you)"}


@role_required("lecturer")
def class_change(request, pk):
    cs = get_object_or_404(ClassSession, pk=pk, offering__lecturer__user=request.user)
    form = ClassChangeForm(request.POST or None, instance=cs)
    form.fields["status"].choices = [c for c in ClassSession.Status.choices if c[0] != "held"]
    if request.method == "POST" and form.is_valid():
        cs = form.save(commit=False)
        if cs.status == ClassSession.Status.SCHEDULED:
            cs.status = ClassSession.Status.MOVED
        if cs.mode == ClassSession.Mode.ONLINE and not cs.meeting_link:
            cs.meeting_link = f"https://meet.jit.si/miu-{cs.offering.code.replace(' ', '').lower()}-{timezone.localtime(cs.starts_at):%Y%m%d}"
        cs.save()
        when = timezone.localtime(cs.starts_at)
        stamp = f"{cs.offering.code} on {when:%a %d %b} at {when:%H:%M}"
        if cs.status == ClassSession.Status.CANCELLED:
            text = f"{stamp} is cancelled."
        elif cs.mode == ClassSession.Mode.ONLINE:
            text = f"{stamp} is now online. The link is on your timetable."
        else:
            text = f"{stamp} is now in {cs.venue}."
        n = NotificationService.notify(
            [s.user for s in cs.offering.enrolled_students()], Notification.Kind.CLASS_CHANGE, text, reverse("academics:timetable")
        )
        messages.success(request, f"Class updated. {n} students were notified.")
        return redirect("academics:course", cs.offering.pk)
    return render(request, "academics/class_change.html", {"cs": cs, "form": form})


# ---------------------------------------------------------------- upcoming (student)
@role_required("student")
def upcoming(request):
    me = request.user.student
    now = timezone.now()
    offs = offerings_for(request.user)
    submitted = set(Submission.objects.filter(student=me).values_list("assignment_id", flat=True))
    pending, done = [], []
    for a in Assignment.objects.filter(offering__in=offs).select_related("offering__course").order_by("due_at"):
        if a.pk in submitted:
            if a.due_at >= now - timedelta(days=3):
                done.append(a)
        elif a.due_at >= now - timedelta(days=14):
            pending.append(a)
    classes = (
        ClassSession.objects.filter(offering__in=offs, ends_at__gte=now)
        .exclude(status="cancelled")
        .select_related("offering__course")
        .order_by("starts_at")[:5]
    )
    meetings = (request.user.meetings_organised.filter(starts_at__gte=now)
                | request.user.meetings_invited.filter(starts_at__gte=now)).select_related("organiser", "invitee")
    return render(request, "academics/upcoming.html", {
        "pending": pending, "done": done, "classes": classes, "meetings": meetings.order_by("starts_at"),
    })


# ---------------------------------------------------------------- assignments
class AssignmentForm(forms.ModelForm):
    due_at = forms.DateTimeField(widget=forms.DateTimeInput(attrs={"type": "datetime-local"}), label="Due date and time")

    class Meta:
        model = Assignment
        fields = ["offering", "title", "instructions", "due_at", "max_score"]
        labels = {"offering": "Course", "max_score": "Marks"}


@role_required("lecturer")
def assignments(request):
    items = Assignment.objects.filter(offering__in=offerings_for(request.user)).select_related("offering__course").order_by("-due_at")
    rows = []
    for a in items:
        rows.append({
            "a": a,
            "enrolled": a.offering.enrolments.count(),
            "subs": a.submissions.count(),
            "ungraded": a.submissions.filter(score__isnull=True).count(),
        })
    return render(request, "academics/assignments.html", {"rows": rows, "now": timezone.now()})


@role_required("lecturer")
def assignment_new(request):
    form = AssignmentForm(request.POST or None, initial={"offering": request.GET.get("offering")})
    form.fields["offering"].queryset = offerings_for(request.user)
    if request.method == "POST" and form.is_valid():
        a = form.save()
        due = timezone.localtime(a.due_at)
        n = NotificationService.notify(
            [s.user for s in a.offering.enrolled_students()], Notification.Kind.ASSIGNMENT,
            f"New in {a.offering.code}: {a.title}, due {due:%a %d %b} at {due:%H:%M}.", reverse("academics:upcoming"),
        )
        messages.success(request, f"Assignment posted. {n} students were notified and will get reminders.")
        return redirect("academics:assignment", a.pk)
    return render(request, "academics/assignment_form.html", {"form": form})


class SubmitForm(forms.Form):
    file = forms.FileField(label="Your work (PDF)", required=False)


@login_required
def assignment_detail(request, pk):
    a = get_object_or_404(Assignment.objects.select_related("offering__course", "offering__lecturer__user"), pk=pk)
    offering_or_403(request.user, a.offering_id)
    if request.user.is_student:
        me = request.user.student
        mine = Submission.objects.filter(assignment=a, student=me).first()
        if request.method == "POST" and not mine:
            form = SubmitForm(request.POST, request.FILES)
            if form.is_valid():
                Submission.objects.create(assignment=a, student=me, file_path=form.cleaned_data.get("file"))
                messages.success(request, "Submitted. Reminders for this assignment have stopped.")
                return redirect("academics:assignment", a.pk)
        return render(request, "academics/assignment_student.html", {"a": a, "mine": mine})
    if not request.user.is_lecturer:
        raise PermissionDenied

    if request.method == "POST":
        sub = get_object_or_404(Submission, pk=request.POST.get("submission"), assignment=a)
        try:
            score = float(request.POST.get("score", ""))
        except ValueError:
            score = None
        if score is None or not 0 <= score <= a.max_score:
            messages.error(request, f"Enter a score between 0 and {a.max_score}.")
        else:
            sub.score = score
            sub.feedback = request.POST.get("feedback", "").strip()
            sub.save()
            NotificationService.notify([sub.student.user], Notification.Kind.GRADE,
                                       f"Your {a.title} has been graded.", reverse("academics:assignment", args=[a.pk]))
            messages.success(request, f"Saved {sub.student.user.full_name}'s score.")
        return redirect(f"{reverse('academics:assignment', args=[a.pk])}#sub-{sub.pk}")
    subs = {s.student_id: s for s in a.submissions.select_related("student__user")}
    roster = [(s, subs.get(s.pk)) for s in a.offering.enrolled_students().order_by("matric_no")]
    graded = sum(1 for s in subs.values() if s.score is not None)
    return render(request, "academics/assignment_lecturer.html",
                  {"a": a, "roster": roster, "count": len(subs), "graded": graded, "now": timezone.now()})


# ---------------------------------------------------------------- attendance
@role_required("lecturer")
def attendance_sessions(request):
    now = timezone.now()
    base = (ClassSession.objects.filter(offering__in=offerings_for(request.user))
            .exclude(status="cancelled").select_related("offering__course"))
    return render(request, "academics/attendance_sessions.html", {
        "today": base.filter(starts_at__date=timezone.localdate()).order_by("starts_at"),
        "recent": base.filter(ends_at__lt=now).order_by("-starts_at")[:10],
        "upcoming": base.filter(starts_at__gt=now).order_by("starts_at")[:6],
    })


def _live_ctx(request, cs):
    token = cs.qr_token()
    url = request.build_absolute_uri(reverse("academics:scan", args=[cs.pk, token]))
    img = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=12, border=1)
    buf = BytesIO()
    img.save(buf)
    svg = buf.getvalue().decode()
    svg = svg[svg.index("<svg"):]
    return {
        "qr_svg": svg, "scan_url": url, "window": settings.QR_WINDOW_SECONDS,
        "present": cs.attendance.select_related("student__user").order_by("-scanned_at"),
        "enrolled": cs.offering.enrolments.count(),
    }


@role_required("lecturer")
def attendance_live(request, pk):
    cs = get_object_or_404(ClassSession.objects.select_related("offering__course"), pk=pk, offering__lecturer__user=request.user)
    return render(request, "academics/attendance_live.html", {"cs": cs, **_live_ctx(request, cs)})


@role_required("lecturer")
def attendance_qr(request, pk):
    """HTMX fragment: a fresh code and the live list, fetched every 15 seconds."""
    cs = get_object_or_404(ClassSession, pk=pk, offering__lecturer__user=request.user)
    return render(request, "academics/_attendance_qr.html", {"cs": cs, **_live_ctx(request, cs)})


@role_required("student")
def scan(request, pk, token):
    cs = get_object_or_404(ClassSession.objects.select_related("offering__course"), pk=pk)
    me = request.user.student
    if not cs.token_is_current(token):
        outcome, detail = "expired", "This code has expired. Codes change every 15 seconds, so scan the one on the screen now."
    elif not cs.offering.enrolments.filter(student=me).exists():
        outcome, detail = "not_enrolled", f"You are not registered for {cs.offering.code}, so this scan was not recorded."
    else:
        _, created = AttendanceRecord.objects.get_or_create(class_session=cs, student=me)
        if created:
            outcome, detail = "ok", f"You are marked present for {cs.offering.code}."
        else:
            outcome, detail = "already", f"You were already marked present for this {cs.offering.code} class."
    st = standings(cs.offering, students=[me])[0]
    return render(request, "academics/scan_result.html", {"cs": cs, "outcome": outcome, "detail": detail, "standing": st})


@role_required("student")
def attendance_mine(request):
    rows = [standings(off, students=[request.user.student])[0] for off in offerings_for(request.user).order_by("course__course_code")]
    return render(request, "academics/attendance_mine.html",
                  {"rows": rows, "minimum": settings.EARLY_WARNING["attendance_min_percent"]})


# ---------------------------------------------------------------- early warning
@role_required("lecturer", "admin")
def early_warning(request):
    offs = offerings_for(request.user).order_by("course__course_code")
    selected = request.GET.get("course", "")
    groups = []
    for off in offs:
        if selected and str(off.pk) != selected:
            continue
        flagged = [s for s in standings(off) if s.flag != "clear"]
        groups.append({"off": off, "flagged": flagged, "total": off.enrolments.count()})
    counts = {
        "red": sum(1 for g in groups for s in g["flagged"] if s.flag == "red"),
        "amber": sum(1 for g in groups for s in g["flagged"] if s.flag == "amber"),
    }
    return render(request, "academics/early_warning.html", {
        "groups": groups, "offerings": offs, "selected": selected, "counts": counts, "rules": settings.EARLY_WARNING,
    })


# ---------------------------------------------------------------- library
@login_required
def library(request):
    q = request.GET.get("q", "").strip()
    kind = request.GET.get("type", "")
    course = request.GET.get("course", "")
    items = LibraryItem.objects.select_related("course")
    if q:
        items = items.filter(Q(title__icontains=q) | Q(author_name__icontains=q) | Q(course__course_code__icontains=q))
    if kind:
        items = items.filter(item_type=kind)
    if course:
        items = items.filter(course_id=course)
    return render(request, "academics/library.html", {
        "items": items, "q": q, "kind": kind, "course": course,
        "courses": Course.objects.filter(libraryitem__isnull=False).distinct(),
        "types": LibraryItem.ItemType.choices,
    })


# ---------------------------------------------------------------- online classes
@login_required
def online_classes(request):
    """Upcoming online classes with their Join links. Lecturers also post new ones here."""
    from .online import OnlineClassForm, default_initial, platform_of

    if not (request.user.is_student or request.user.is_lecturer or request.user.is_faculty_admin):
        raise PermissionDenied
    form = None
    if request.user.is_lecturer:
        form = OnlineClassForm(request.user, request.POST or None, initial=default_initial())
        if request.method == "POST" and form.is_valid():
            cs = form.save()
            when = timezone.localtime(cs.starts_at)
            label = platform_of(cs.meeting_link)[0]
            n = NotificationService.notify(
                [s.user for s in cs.offering.enrolled_students()], Notification.Kind.CLASS_CHANGE,
                f"{cs.offering.code} has an online class on {when:%a %-d %b} at {when:%H:%M} on {label}. "
                "The Join button is on your timetable.", reverse("academics:online"))
            messages.success(request, f"Online class posted. {n} students were notified and see a Join button.")
            return redirect("academics:online")
    now = timezone.now()
    qs = (ClassSession.objects.filter(offering__in=offerings_for(request.user), mode=ClassSession.Mode.ONLINE,
                                      ends_at__gte=now - timedelta(minutes=5))
          .exclude(status=ClassSession.Status.CANCELLED).select_related("offering__course", "offering__lecturer__user")
          .order_by("starts_at"))
    sessions = list(qs[:40])
    live = [s for s in sessions if s.starts_at <= now + timedelta(minutes=10)]
    later = [s for s in sessions if s not in live]
    days = []
    for s in later:
        d = timezone.localtime(s.starts_at).date()
        if not days or days[-1]["date"] != d:
            days.append({"date": d, "sessions": []})
        days[-1]["sessions"].append(s)
    held = (ClassSession.objects.filter(offering__in=offerings_for(request.user), mode=ClassSession.Mode.ONLINE,
                                        status=ClassSession.Status.HELD).count())
    return render(request, "academics/online.html", {"form": form, "live": live, "days": days[:7],
                                                     "upcoming_count": len(later), "held": held, "now": now})


# ---------------------------------------------------------------- teaching load
def load_rows(offerings):
    now = timezone.now()
    rows = []
    for off in offerings:
        sessions = list(off.class_sessions.exclude(status=ClassSession.Status.CANCELLED))
        weeks = {timezone.localtime(s.starts_at).isocalendar()[:2] for s in sessions} or {None}
        hours = sum((s.ends_at - s.starts_at).total_seconds() for s in sessions) / 3600
        rows.append({
            "off": off,
            "students": off.enrolments.count(),
            "weekly_hours": round(hours / len(weeks), 1) if sessions else 0,
            "held": sum(1 for s in sessions if s.ends_at < now),
            "left": sum(1 for s in sessions if s.ends_at >= now),
            "online": sum(1 for s in sessions if s.mode == ClassSession.Mode.ONLINE),
            "next": next((s for s in sorted(sessions, key=lambda s: s.starts_at) if s.ends_at >= now), None),
        })
    return rows


@role_required("lecturer", "admin")
def teaching_load(request):
    from accounts.models import Lecturer

    lecturers = Lecturer.objects.select_related("user", "department")
    if request.user.is_lecturer:
        lecturer = request.user.lecturer
    else:
        lecturer = lecturers.filter(pk=request.GET.get("lecturer") or 0).first() or lecturers.first()
    offs = (CourseOffering.objects.filter(lecturer=lecturer, academic_session=settings.MIU_SESSION)
            .select_related("course").order_by("course__course_code"))
    rows = load_rows(offs)
    totals = {
        "courses": len(rows),
        "units": sum(r["off"].course.credit_units for r in rows),
        "students": sum(r["students"] for r in rows),
        "weekly_hours": round(sum(r["weekly_hours"] for r in rows), 1),
        "left": sum(r["left"] for r in rows),
    }
    return render(request, "academics/teaching_load.html", {
        "lecturer": lecturer, "rows": rows, "totals": totals,
        "lecturers": lecturers if request.user.is_faculty_admin else None,
    })


# ---------------------------------------------------------------- course assignment (admin office)
@role_required("admin")
def course_assignment(request):
    from accounts.models import Lecturer

    lecturers = list(Lecturer.objects.select_related("user", "department"))
    offs = (CourseOffering.objects.filter(academic_session=settings.MIU_SESSION)
            .select_related("course__department", "lecturer__user").order_by("course__course_code"))
    if request.method == "POST":
        off = get_object_or_404(offs, pk=request.POST.get("offering") or 0)
        new = next((l for l in lecturers if str(l.pk) == request.POST.get("lecturer")), None)
        if new and new != off.lecturer:
            old = off.lecturer
            off.lecturer = new
            off.save(update_fields=["lecturer"])
            NotificationService.notify([new.user], Notification.Kind.ANNOUNCEMENT,
                                       f"You now teach {off.code} {off.course.title} this session.",
                                       reverse("academics:teaching_load"))
            NotificationService.notify([old.user], Notification.Kind.ANNOUNCEMENT,
                                       f"{off.code} {off.course.title} has moved to {new.user.full_name}.",
                                       reverse("academics:teaching_load"))
            messages.success(request, f"{off.code} is now taught by {new.user.full_name}. Both lecturers were told.")
        return redirect("academics:assign")
    load = {l.pk: {"lecturer": l, "courses": 0, "units": 0} for l in lecturers}
    for off in offs:
        load[off.lecturer_id]["courses"] += 1
        load[off.lecturer_id]["units"] += off.course.credit_units
    return render(request, "academics/assign.html", {
        "offs": offs, "lecturers": lecturers,
        "load": sorted(load.values(), key=lambda r: (-r["units"], r["lecturer"].user.full_name)),
    })

import csv
from datetime import timedelta
from io import TextIOWrapper

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils import timezone

from academics.models import Assignment, ClassSession, Submission
from academics.warnings import standings
from accounts.models import Department, Lecturer, Student, User
from comms.models import Announcement, Meeting
from core.permissions import offerings_for, role_required
from core.templatetags.ui import short_naira
from services.models import FeeItem, Payment, Ticket
from services.views import fee_statement_for


def greeting():
    hour = timezone.localtime().hour
    if hour < 12:
        return "Good morning"
    if hour < 16:
        return "Good afternoon"
    return "Good evening"


@login_required
def home(request):
    ctx = {"greeting": greeting(), "today": timezone.localdate(), "now": timezone.now()}
    builder = {"student": student_home, "lecturer": lecturer_home, "staff": staff_home, "admin": admin_home}[request.user.role]
    template, extra = builder(request)
    ctx.update(extra)
    return render(request, template, ctx)


def _live_class(offs):
    """An online class on now, or starting in the next ten minutes."""
    now = timezone.now()
    return (ClassSession.objects.filter(offering__in=offs, mode="online", starts_at__lte=now + timedelta(minutes=10),
                                        ends_at__gte=now).exclude(status="cancelled")
            .select_related("offering__course", "offering__lecturer__user").order_by("starts_at").first())


def _next_classes(offs, n=4):
    return (ClassSession.objects.filter(offering__in=offs, ends_at__gte=timezone.now())
            .select_related("offering__course").order_by("starts_at")[:n])


from admissions.models import Application, Referral  # noqa: E402
from admissions.referrals import code_for  # noqa: E402


def student_home(request):
    user = request.user
    me = user.student
    offs = offerings_for(user)
    now = timezone.now()
    submitted = set(Submission.objects.filter(student=me).values_list("assignment_id", flat=True))
    due = [a for a in Assignment.objects.filter(offering__in=offs, due_at__gte=now - timedelta(days=7))
           .select_related("offering__course").order_by("due_at") if a.pk not in submitted][:5]
    stand = [standings(o, students=[me])[0] for o in offs.order_by("course__course_code")]
    news = (Announcement.objects.filter(Q(offering__isnull=True) | Q(offering__in=offs))
            .select_related("author", "offering__course")[:4])
    meeting = (Meeting.objects.filter(Q(organiser=user) | Q(invitee=user), starts_at__gte=now, status="confirmed")
               .select_related("organiser", "invitee").order_by("starts_at").first())
    fees = fee_statement_for(me)
    week = [a for a in due if a.due_at <= now + timedelta(days=7)]
    soonest = min((a.due_at for a in due), default=None)
    with_att = [s for s in stand if s.attendance_percent is not None]
    lowest = min(with_att, key=lambda s: s.attendance_percent, default=None)
    open_tickets = Ticket.objects.filter(raised_by=user).exclude(status="resolved").count()
    hero = {
        "eyebrow": f"Faculty of Computing · {timezone.localdate():%A %-d %B}",
        "title": f"{greeting()}, {user.first_name}",
        "sub": f"{me.level} level {me.department.name}. Here is what needs you this week.",
        "figures": [
            {"value": len(week), "label": "due in the next 7 days", "href": reverse("academics:upcoming"),
             "tone": "soon" if soonest and soonest <= now + timedelta(days=1) else ""},
            {"value": f"{lowest.attendance_percent}%" if lowest else "–",
             "label": f"lowest attendance, {lowest.enrolment.offering.code}" if lowest else "no classes held yet",
             "href": reverse("academics:attendance_mine"),
             "tone": "late" if lowest and lowest.attendance_percent < 75 else ""},
            {"value": short_naira(fees["balance"]) if fees["balance"] > 0 else "Paid",
             "label": "fees balance this session", "href": reverse("services:fees"),
             "tone": "late" if fees["balance"] > 0 else ""},
            {"value": open_tickets, "label": "complaints still open", "href": reverse("services:my_tickets")},
        ],
        "actions": [
            {"label": "Timetable", "icon": "calendar-days", "href": reverse("academics:timetable")},
            {"label": "Ask the study assistant", "icon": "book-open-text", "href": reverse("ai:study"), "primary": True},
        ],
    }
    return "core/home_student.html", {
        "hero": hero,
        "due": due, "standings": stand, "below": [s for s in stand if s.flag != "clear" and s.attendance_percent is not None and s.attendance_percent < 75],
        "fees": fees, "news": news, "meeting": meeting, "next_classes": _next_classes(offs),
        "open_tickets": open_tickets, "live": _live_class(offs), "ref_code": code_for(user),
        "ref_link": request.build_absolute_uri(reverse("admissions:apply") + f"?ref={code_for(user)}"),
        "ref_count": Application.objects.filter(referred_by=user).count() + Referral.objects.filter(referrer_user=user).count(),
    }


def lecturer_home(request):
    user = request.user
    offs = offerings_for(user).order_by("course__course_code")
    now = timezone.now()
    today = (ClassSession.objects.filter(offering__in=offs, starts_at__date=timezone.localdate())
             .select_related("offering__course").order_by("starts_at"))
    courses, red, amber = [], 0, 0
    for off in offs:
        st = standings(off)
        r = sum(1 for s in st if s.flag == "red")
        a = sum(1 for s in st if s.flag == "amber")
        red, amber = red + r, amber + a
        courses.append({"off": off, "students": len(st), "red": r, "amber": a})
    to_grade = (Assignment.objects.filter(offering__in=offs, due_at__lt=now)
                .annotate(ungraded=Count("submissions", filter=Q(submissions__score__isnull=True)))
                .filter(ungraded__gt=0).select_related("offering__course").order_by("due_at"))
    meetings = (Meeting.objects.filter(Q(organiser=user) | Q(invitee=user), ends_at__gte=now)
                .exclude(status__in=["declined", "cancelled"]).select_related("organiser", "invitee").order_by("starts_at")[:4])
    ungraded = sum(a.ungraded for a in to_grade)
    hero = {
        "eyebrow": f"Faculty of Computing · {timezone.localdate():%A %-d %B}",
        "title": f"{greeting()}, {user.full_name}",
        "sub": f"{len(courses)} course{'s' if len(courses) != 1 else ''} this semester and "
               f"{sum(c['students'] for c in courses)} enrolments.",
        "figures": [
            {"value": today.count(), "label": "classes today", "href": reverse("academics:attendance_sessions")},
            {"value": ungraded, "label": "submissions to grade", "href": reverse("academics:assignments"),
             "tone": "soon" if ungraded else ""},
            {"value": red + amber, "label": f"students flagged ({red} red)", "href": reverse("academics:early_warning"),
             "tone": "late" if red else ("soon" if amber else "")},
            {"value": len(meetings), "label": "meetings coming up", "href": reverse("comms:meetings")},
        ],
        "actions": [
            {"label": "Post a notice", "icon": "megaphone", "href": reverse("comms:announcements")},
            {"label": "New assignment", "icon": "plus", "href": reverse("academics:assignment_new"), "primary": True},
        ],
    }
    return "core/home_lecturer.html", {
        "hero": hero,
        "today_classes": today, "courses": courses, "red": red, "amber": amber, "to_grade": to_grade,
        "meetings": meetings, "next_classes": _next_classes(offs, 3), "live": _live_class(offs),
        "students_total": sum(c["students"] for c in courses),
    }


def staff_home(request):
    user = request.user
    office = user.office_staff.office
    now = timezone.now()
    open_t = Ticket.objects.filter(office=office).exclude(status="resolved").select_related("raised_by")
    ctx = {
        "office": office,
        "open_count": open_t.count(),
        "overdue": open_t.filter(due_at__lt=now).order_by("due_at"),
        "new": open_t.filter(status="new").order_by("-created_at")[:6],
        "callbacks": open_t.filter(category="callback").count(),
        "mine": open_t.filter(assigned_to=user).count(),
    }
    overdue_n = ctx["overdue"].count()
    ctx["hero"] = {
        "eyebrow": f"{office.name} · {timezone.localdate():%A %-d %B}",
        "title": f"{greeting()}, {user.first_name}",
        "sub": f"{ctx['open_count']} open ticket{'s' if ctx['open_count'] != 1 else ''} for {office.name}"
               + (f", {overdue_n} past the reply deadline." if overdue_n else ", none past the reply deadline."),
        "figures": [
            {"value": ctx["open_count"], "label": "open tickets", "href": reverse("services:crm")},
            {"value": overdue_n, "label": "past the reply deadline", "href": reverse("services:crm"),
             "tone": "late" if overdue_n else ""},
            {"value": ctx["callbacks"], "label": "call-backs waiting", "href": reverse("services:crm")},
            {"value": ctx["mine"], "label": "assigned to you", "href": reverse("services:crm")},
        ],
        "actions": [{"label": "Open the inbox", "icon": "inbox", "href": reverse("services:crm"), "primary": True}],
    }
    if office.name == "Bursary":
        charged = FeeItem.objects.aggregate(t=Sum("amount"))["t"] or 0
        paid = Payment.objects.aggregate(t=Sum("amount"))["t"] or 0
        ctx["fees"] = {"charged": charged, "paid": paid, "outstanding": charged - paid,
                       "percent": round(paid / charged * 100) if charged else 0,
                       "recent": Payment.objects.select_related("student__user").order_by("-paid_on", "-id")[:5]}
    if office.name == "Admissions":
        ctx["leads"] = Ticket.objects.filter(category="admissions").exclude(status="resolved").count()
    return "core/home_staff.html", ctx


def admin_home(request):
    now = timezone.now()
    open_t = Ticket.objects.exclude(status="resolved")
    offs = offerings_for(request.user)
    red = amber = 0
    for off in offs:
        for s in standings(off):
            red += s.flag == "red"
            amber += s.flag == "amber"
    by_office = (open_t.values("office__name").annotate(n=Count("id"), late=Count("id", filter=Q(due_at__lt=now)))
                 .order_by("office__name"))
    counts_open = open_t.count()
    escalated_n = open_t.filter(escalated=True).count()
    hero = {
        "eyebrow": f"Faculty of Computing · {timezone.localdate():%A %-d %B}",
        "title": greeting(),
        "sub": "How the faculty stands this week, across courses and offices.",
        "figures": [
            {"value": Student.objects.count(), "label": f"students, {Lecturer.objects.count()} lecturers",
             "href": reverse("core:people")},
            {"value": red, "label": "red flags across courses", "href": reverse("academics:early_warning"),
             "tone": "late" if red else ""},
            {"value": amber, "label": "amber flags", "href": reverse("academics:early_warning"),
             "tone": "soon" if amber else ""},
            {"value": counts_open, "label": "open tickets, all offices", "href": reverse("services:crm")},
            {"value": escalated_n, "label": "escalated to heads", "href": reverse("services:crm"),
             "tone": "late" if escalated_n else ""},
        ],
        "actions": [
            {"label": "Import people", "icon": "upload", "href": reverse("core:people")},
            {"label": "Faculty notice", "icon": "megaphone", "href": reverse("comms:announcements"), "primary": True},
        ],
    }
    return "core/home_admin.html", {
        "hero": hero,
        "counts": {
            "students": Student.objects.count(), "lecturers": Lecturer.objects.count(),
            "offerings": offs.count(), "open_tickets": open_t.count(),
            "escalated": open_t.filter(escalated=True).count(), "red": red, "amber": amber,
        },
        "by_office": by_office,
        "escalated": open_t.filter(escalated=True).select_related("office"),
        "news": Announcement.objects.select_related("author", "offering__course")[:4],
    }


# ---------------------------------------------------------------- people and data (FR1)
@role_required("admin")
def people(request):
    if request.method == "POST" and "file" in request.FILES:
        created, problems = import_people(request.FILES["file"])
        if created:
            messages.success(request, f"Imported {created} people.")
        if problems:
            messages.error(request, f"Skipped {len(problems)} rows: " + "; ".join(problems[:4]))
        return redirect("core:people")
    return render(request, "core/people.html", {
        "students": Student.objects.select_related("user", "department").order_by("matric_no"),
        "lecturers": Lecturer.objects.select_related("user", "department"),
        "counts": {r: User.objects.filter(role=r).count() for r in ("student", "lecturer", "staff", "admin")},
    })


def import_people(upload):
    """CSV columns: role, full_name, email, number, department, level.

    `number` is the matric number for students and the staff number for
    lecturers. New accounts get an unusable password until they set one.
    """
    created, problems = 0, []
    reader = csv.DictReader(TextIOWrapper(upload, encoding="utf-8-sig"))
    for n, row in enumerate(reader, start=2):
        try:
            role = row["role"].strip().lower()
            if role not in ("student", "lecturer", "staff", "admin"):
                raise ValueError("role")
            dept, _ = Department.objects.get_or_create(name=(row.get("department") or "").strip() or "Software Engineering")
            with transaction.atomic():
                u = User(full_name=row["full_name"].strip(), email=row["email"].strip().lower(), role=role)
                u.set_unusable_password()
                u.save()
                if role == "student":
                    Student.objects.create(user=u, matric_no=row["number"].strip(), department=dept,
                                           level=int(row.get("level") or 100))
                elif role == "lecturer":
                    Lecturer.objects.create(user=u, staff_no=row["number"].strip(), department=dept)
            created += 1
        except IntegrityError:
            problems.append(f"row {n} is already in the system")
        except (KeyError, ValueError, AttributeError):
            problems.append(f"row {n} has a missing or wrong value")
    return created, problems


@login_required
def design(request):
    """Reference page for the design system, kept with the code it documents."""
    colours = [
        ("bg-forest-800", "Faculty green", "Navigation, primary buttons, things that are done"),
        ("bg-ochre-500", "Ochre", "Due soon, amber flags, the current page marker"),
        ("bg-brick-600", "Brick", "Overdue, red flags, balances owed"),
        ("bg-dusk-700", "Dusk blue", "Online classes and meeting links"),
        ("bg-paper", "Paper", "The page behind everything"),
        ("bg-sheet", "Sheet", "Panels and tables"),
        ("bg-ink", "Ink", "Body text"),
    ]
    return render(request, "core/design.html", {"colours": colours})

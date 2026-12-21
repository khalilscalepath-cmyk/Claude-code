from datetime import datetime, timedelta

from django import forms
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db.models import Max, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone

from academics.models import CourseOffering
from accounts.models import User
from core.permissions import offerings_for

from .models import Announcement, Conversation, Meeting, Message, Notification
from .notifications import NotificationService


# ---------------------------------------------------------------- announcements
class AnnouncementForm(forms.ModelForm):
    class Meta:
        model = Announcement
        fields = ["offering", "title", "body"]
        labels = {"offering": "Send to", "body": "Message"}
        widgets = {"body": forms.Textarea(attrs={"rows": 5})}


def can_post(user):
    return user.role in ("lecturer", "staff", "admin")


@login_required
def announcements(request):
    user = request.user
    offs = offerings_for(user)
    qs = Announcement.objects.select_related("author", "offering__course")
    if user.role in ("student", "lecturer"):
        qs = qs.filter(Q(offering__isnull=True) | Q(offering__in=offs))
    form = None
    if can_post(user):
        form = AnnouncementForm(request.POST or None)
        if user.is_lecturer:
            form.fields["offering"].queryset = offs
            form.fields["offering"].empty_label = None
        else:
            form.fields["offering"].queryset = CourseOffering.objects.select_related("course")
            form.fields["offering"].empty_label = "Whole faculty"
        if request.method == "POST" and form.is_valid():
            a = form.save(commit=False)
            a.author = user
            a.save()
            # FR3: everyone affected gets an in-app notification (push and e-mail in the pilot)
            if a.offering:
                recipients = [s.user for s in a.offering.enrolled_students()]
            else:
                recipients = list(User.objects.filter(role__in=["student", "lecturer"], is_active=True))
            n = NotificationService.notify(recipients, Notification.Kind.ANNOUNCEMENT, a.title, reverse("comms:announcements"))
            messages.success(request, f"Posted. {n} people were notified.")
            return redirect("comms:announcements")
    course = request.GET.get("course")
    if course:
        qs = qs.filter(offering_id=course)
    return render(request, "comms/announcements.html", {"items": qs[:40], "form": form, "offerings": offs, "course": course})


# ---------------------------------------------------------------- notifications
@login_required
def notifications(request):
    items = request.user.notifications.all()[:50]
    unread = [n.pk for n in items if not n.is_read]
    response = render(request, "comms/notifications.html", {"items": items, "unread": set(unread)})
    request.user.notifications.filter(pk__in=unread).update(is_read=True)
    return response


@login_required
def open_notification(request, pk):
    n = get_object_or_404(Notification, pk=pk, user=request.user)
    n.is_read = True
    n.save(update_fields=["is_read"])
    return redirect(n.link or "core:home")


# ---------------------------------------------------------------- messages
def _conversations(user):
    return (
        Conversation.objects.filter(members=user)
        .select_related("offering__course")
        .annotate(last=Max("messages__sent_at"))
        .order_by("-last")
    )


@login_required
def inbox(request):
    convs = list(_conversations(request.user))
    if convs and request.headers.get("HX-Request") is None and request.GET.get("list") is None:
        # On a wide screen the inbox opens the newest conversation.
        return redirect("comms:conversation", convs[0].pk)
    return render(request, "comms/inbox.html", {"convs": _decorate(convs, request.user), "active": None})


def _decorate(convs, user):
    out = []
    for c in convs:
        last = c.messages.select_related("sender").last()
        other = None
        if c.kind == Conversation.Kind.DIRECT:
            other = next((m for m in c.members.all() if m.pk != user.pk), None)
        out.append({"c": c, "title": c.title_for(user), "last": last, "other": other})
    return out


@login_required
def conversation(request, pk):
    conv = get_object_or_404(Conversation.objects.select_related("offering__course"), pk=pk)
    if not conv.members.filter(pk=request.user.pk).exists():
        raise PermissionDenied
    if request.method == "POST":
        body = request.POST.get("body", "").strip()
        if body:
            Message.objects.create(conversation=conv, sender=request.user, body=body[:4000])
            if conv.kind == Conversation.Kind.DIRECT:
                others = conv.members.exclude(pk=request.user.pk)
                NotificationService.notify(others, Notification.Kind.MESSAGE, f"{request.user.full_name} sent you a message.",
                                           reverse("comms:conversation", args=[conv.pk]))
        if request.headers.get("HX-Request"):
            return render(request, "comms/_messages.html", {"conv": conv, "msgs": conv.messages.select_related("sender")})
        return redirect("comms:conversation", conv.pk)
    msgs = conv.messages.select_related("sender")
    if request.headers.get("HX-Request"):
        return render(request, "comms/_messages.html", {"conv": conv, "msgs": msgs})
    other = conv.members.exclude(pk=request.user.pk).first() if conv.kind == Conversation.Kind.DIRECT else None
    return render(request, "comms/inbox.html", {
        "convs": _decorate(_conversations(request.user), request.user), "active": conv, "msgs": msgs,
        "title": conv.title_for(request.user), "other": other,
        "member_count": conv.members.count(),
    })


@login_required
def new_direct(request, user_id):
    other = get_object_or_404(User, pk=user_id, is_active=True)
    if other == request.user:
        return redirect("comms:inbox")
    existing = (Conversation.objects.filter(kind=Conversation.Kind.DIRECT, members=request.user)
                .filter(members=other).first())
    if existing:
        return redirect("comms:conversation", existing.pk)
    conv = Conversation.objects.create(kind=Conversation.Kind.DIRECT)
    conv.add_member(request.user)
    conv.add_member(other)
    return redirect("comms:conversation", conv.pk)


@login_required
def people(request):
    """Who a user can message: their lecturers and classmates, or their students."""
    user = request.user
    offs = offerings_for(user)
    if user.is_student:
        lecturers = User.objects.filter(lecturer__offerings__in=offs).distinct()
        staff = User.objects.filter(role="staff")
        groups = [("Your lecturers", lecturers), ("Offices", staff)]
    elif user.is_lecturer:
        students = User.objects.filter(student__enrolments__offering__in=offs).distinct().order_by("full_name")
        colleagues = User.objects.filter(role="lecturer").exclude(pk=user.pk)
        groups = [("Lecturers", colleagues), ("Your students", students)]
    else:
        groups = [("Lecturers", User.objects.filter(role="lecturer")), ("Office staff", User.objects.filter(role="staff").exclude(pk=user.pk))]
    return render(request, "comms/people.html", {"groups": groups})


# ---------------------------------------------------------------- meetings
class MeetingForm(forms.Form):
    invitee = forms.ModelChoiceField(queryset=User.objects.none(), label="Meet with")
    date = forms.DateField(widget=forms.DateInput(attrs={"type": "date"}))
    start = forms.TimeField(widget=forms.TimeInput(attrs={"type": "time"}), label="Start time")
    minutes = forms.TypedChoiceField(choices=[(15, "15 minutes"), (30, "30 minutes"), (45, "45 minutes")], coerce=int, initial=30, label="Length")

    def clean(self):
        data = super().clean()
        if data.get("date") and data.get("start"):
            starts = timezone.make_aware(datetime.combine(data["date"], data["start"]))
            if starts < timezone.now():
                raise forms.ValidationError("Pick a time in the future.")
            data["starts_at"] = starts
        return data


@login_required
def meetings(request):
    user = request.user
    form = MeetingForm(request.POST or None, initial={"invitee": request.GET.get("with")})
    offs = offerings_for(user)
    if user.is_student:
        form.fields["invitee"].queryset = User.objects.filter(lecturer__offerings__in=offs).distinct()
    else:
        form.fields["invitee"].queryset = User.objects.filter(
            Q(student__enrolments__offering__in=offs) | Q(role__in=["lecturer", "staff"])
        ).exclude(pk=user.pk).distinct().order_by("full_name")
    if request.method == "POST" and form.is_valid():
        starts = form.cleaned_data["starts_at"]
        invitee = form.cleaned_data["invitee"]
        m = Meeting.objects.create(
            organiser=user, invitee=invitee, starts_at=starts, ends_at=starts + timedelta(minutes=form.cleaned_data["minutes"]),
            room_link=f"https://meet.jit.si/miu-meeting-{starts:%Y%m%d%H%M}-{user.pk}-{invitee.pk}",
        )
        NotificationService.notify([invitee], Notification.Kind.MEETING,
                                   f"{user.full_name} asked to meet on {timezone.localtime(starts):%a %d %b at %H:%M}.",
                                   reverse("comms:meetings"))
        messages.success(request, f"Request sent to {invitee.full_name}. You'll be told when they answer.")
        return redirect("comms:meetings")
    now = timezone.now()
    mine = Meeting.objects.filter(Q(organiser=user) | Q(invitee=user)).select_related("organiser", "invitee")
    return render(request, "comms/meetings.html", {
        "form": form,
        "upcoming": mine.filter(ends_at__gte=now).exclude(status__in=["declined", "cancelled"]).order_by("starts_at"),
        "past": mine.filter(ends_at__lt=now).order_by("-starts_at")[:5],
    })


@login_required
def meeting_answer(request, pk):
    m = get_object_or_404(Meeting, pk=pk)
    if request.method != "POST":
        return redirect("comms:meetings")
    action = request.POST.get("action")
    if action in ("confirm", "decline") and m.invitee == request.user:
        m.status = Meeting.Status.CONFIRMED if action == "confirm" else Meeting.Status.DECLINED
        word = "accepted" if action == "confirm" else "declined"
        NotificationService.notify([m.organiser], Notification.Kind.MEETING,
                                   f"{request.user.full_name} {word} your meeting on {timezone.localtime(m.starts_at):%a %d %b}.",
                                   reverse("comms:meetings"))
    elif action == "cancel" and request.user in (m.organiser, m.invitee):
        m.status = Meeting.Status.CANCELLED
        other = m.invitee if request.user == m.organiser else m.organiser
        NotificationService.notify([other], Notification.Kind.MEETING,
                                   f"{request.user.full_name} cancelled the meeting on {timezone.localtime(m.starts_at):%a %d %b}.",
                                   reverse("comms:meetings"))
    else:
        raise PermissionDenied
    m.save()
    return redirect("comms:meetings")

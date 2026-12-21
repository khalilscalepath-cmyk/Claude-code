"""Online classes: which platform a meeting link belongs to, and the form a lecturer posts one with."""

from datetime import datetime, time, timedelta
from urllib.parse import urlparse

from django import forms
from django.utils import timezone

from .models import ClassSession, CourseOffering

# Host suffix -> (label, short key used for the colour of the Join button)
PLATFORMS = [
    ("zoom.us", "Zoom", "zoom"),
    ("meet.google.com", "Google Meet", "meet"),
    ("teams.microsoft.com", "Microsoft Teams", "teams"),
    ("teams.live.com", "Microsoft Teams", "teams"),
    ("meet.jit.si", "Jitsi Meet", "jitsi"),
]


def platform_of(url):
    """('Zoom', 'zoom') for a Zoom link; ('Online', 'other') for anything else."""
    host = (urlparse(url or "").hostname or "").lower()
    for suffix, label, key in PLATFORMS:
        if host == suffix or host.endswith("." + suffix):
            return label, key
    return ("Online", "other")


def jitsi_room(offering, starts_at):
    return f"https://meet.jit.si/miu-{offering.code.replace(' ', '').lower()}-{timezone.localtime(starts_at):%Y%m%d%H%M}"


class OnlineClassForm(forms.Form):
    offering = forms.ModelChoiceField(queryset=CourseOffering.objects.none(), label="Course", empty_label="Choose a course")
    day = forms.DateField(label="Date", widget=forms.DateInput(attrs={"type": "date"}, format="%Y-%m-%d"))
    start = forms.TimeField(label="Starts", widget=forms.TimeInput(attrs={"type": "time"}, format="%H:%M"))
    end = forms.TimeField(label="Ends", widget=forms.TimeInput(attrs={"type": "time"}, format="%H:%M"))
    meeting_link = forms.URLField(
        label="Zoom or Google Meet link", required=False, assume_scheme="https",
        help_text="Paste the invite link. Leave it empty and a Jitsi room is made for you.")

    def __init__(self, lecturer_user, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["offering"].queryset = (CourseOffering.objects.filter(lecturer__user=lecturer_user)
                                            .select_related("course").order_by("course__course_code"))
        self.fields["offering"].label_from_instance = lambda o: f"{o.code} {o.course.title}"

    def clean_meeting_link(self):
        url = self.cleaned_data["meeting_link"].strip()
        if url and platform_of(url)[1] == "other":
            raise forms.ValidationError("Use a Zoom, Google Meet, Microsoft Teams or Jitsi link.")
        return url

    def clean(self):
        data = super().clean()
        day, start, end = data.get("day"), data.get("start"), data.get("end")
        if day and start and end:
            tz = timezone.get_current_timezone()
            starts = timezone.make_aware(datetime.combine(day, start), tz)
            ends = timezone.make_aware(datetime.combine(day, end), tz)
            if ends <= starts:
                self.add_error("end", "The class has to end after it starts.")
            elif ends - starts > timedelta(hours=4):
                self.add_error("end", "A class can be at most four hours long.")
            elif ends < timezone.now():
                self.add_error("day", "That time has already passed.")
            data["starts_at"], data["ends_at"] = starts, ends
        return data

    def save(self):
        off = self.cleaned_data["offering"]
        starts = self.cleaned_data["starts_at"]
        return ClassSession.objects.create(
            offering=off, starts_at=starts, ends_at=self.cleaned_data["ends_at"], mode=ClassSession.Mode.ONLINE,
            venue="", meeting_link=self.cleaned_data["meeting_link"] or jitsi_room(off, starts))


def default_initial():
    tomorrow = timezone.localdate() + timedelta(days=1)
    while tomorrow.weekday() >= 5:
        tomorrow += timedelta(days=1)
    return {"day": tomorrow, "start": time(10, 0), "end": time(12, 0)}

"""Hourly background jobs (Figure 3.4).

In the pilot Celery runs these every hour. In the demo, run this command
from cron or Windows Task Scheduler, or by hand:

    python manage.py run_jobs
"""

from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.urls import reverse
from django.utils import timezone

from academics.models import Assignment, Submission
from comms.models import Notification
from comms.notifications import NotificationService
from services.models import Ticket


def send_reminders(now=None):
    """FR7: remind students who have not submitted, at 4 days, 1 day and on the due day."""
    now = now or timezone.now()
    today = timezone.localdate()
    sent = 0
    horizon = now + timedelta(days=max(settings.REMINDER_DAYS) + 1)
    for a in Assignment.objects.filter(due_at__gte=now - timedelta(days=1), due_at__lte=horizon).select_related("offering__course"):
        days = (timezone.localtime(a.due_at).date() - today).days
        if days not in settings.REMINDER_DAYS and days >= 0:
            continue
        label = {0: "is due today", 1: "is due tomorrow"}.get(days, f"is due in {days} days")
        if days < 0:
            label = "is now overdue"
        message = f"{a.offering.code}: {a.title} {label}."
        done = set(Submission.objects.filter(assignment=a).values_list("student_id", flat=True))
        for s in a.offering.enrolled_students():
            if s.pk in done:
                continue
            # one reminder per point, never repeated
            if Notification.objects.filter(user=s.user, kind="reminder", message=message).exists():
                continue
            NotificationService.notify([s.user], Notification.Kind.REMINDER, message, reverse("academics:assignment", args=[a.pk]))
            sent += 1
    return sent


def escalate_tickets(now=None):
    """FR12: tickets past their response deadline go to the head of the office."""
    now = now or timezone.now()
    count = 0
    for t in Ticket.objects.filter(escalated=False, due_at__lt=now).exclude(status="resolved").select_related("office"):
        t.escalated = True
        t.save(update_fields=["escalated"])
        if t.office.head_user:
            NotificationService.notify([t.office.head_user], Notification.Kind.TICKET,
                                       f"{t.reference} is past its reply deadline and has been escalated to you.",
                                       reverse("services:ticket", args=[t.pk]))
        count += 1
    return count


class Command(BaseCommand):
    help = "Send assignment reminders and escalate overdue tickets."

    def handle(self, *args, **options):
        from services import fee_reminders

        r = send_reminders()
        e = escalate_tickets()
        stage, f = fee_reminders.run()
        self.stdout.write(f"{r} reminders sent, {e} tickets escalated, {f} fee reminders"
                          f"{' (' + stage + ')' if stage else ''} sent in-app.")

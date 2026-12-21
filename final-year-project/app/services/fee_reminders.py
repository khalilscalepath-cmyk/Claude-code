"""Automatic fee reminders (demo mode).

Nobody sets these up by hand. Each run (the `run_jobs` command, or "Run now"
on the Fee reminders page) checks every student with a balance against the
schedule below and writes a reminder for those due one. The wording is drafted
per student: by Claude when an API key is set, otherwise from a template.
In the demo they go out only as in-app notifications. Nothing is e-mailed or
texted, whatever SEND_NOTIFICATION_EMAILS says.
"""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.db.models import Sum
from django.urls import reverse
from django.utils import timezone

from accounts.models import Student
from comms.models import Notification

# Days before the fee deadline when a reminder goes out; after it, once a week.
BEFORE_DEADLINE = [30, 14, 7, 1]
AFTER_EVERY = 7
LINK_KEY = "reminder"


def deadline():
    return date.fromisoformat(getattr(settings, "FEE_DEADLINE", "2027-01-15"))


def money(v):
    return f"₦{float(v):,.0f}"


@dataclass
class Account:
    student: Student
    charged: Decimal
    paid: Decimal

    @property
    def balance(self):
        return self.charged - self.paid

    @property
    def state(self):
        if self.balance <= 0:
            return "paid"
        return "part" if self.paid > 0 else "unpaid"


def accounts():
    out = []
    for s in Student.objects.select_related("user").order_by("matric_no"):
        charged = s.fee_items.aggregate(t=Sum("amount"))["t"] or Decimal(0)
        paid = s.payments.aggregate(t=Sum("amount"))["t"] or Decimal(0)
        out.append(Account(s, charged, paid))
    return out


def stage_for(day):
    """(slug, words) for the reminder point that falls on `day`, or None."""
    days = (deadline() - day).days
    if days in BEFORE_DEADLINE:
        return f"d-{days}", f"{days} day{'s' if days != 1 else ''} before the deadline"
    if days == 0:
        return "d-0", "on the deadline"
    if days < 0 and (-days) % AFTER_EVERY == 0:
        return f"d+{-days}", f"{-days} days after the deadline"
    return None


def schedule(start=None, n=5):
    """The next n reminder days from `start` (today by default)."""
    day, out = start or timezone.localdate(), []
    while len(out) < n and day < (start or timezone.localdate()) + timedelta(days=200):
        st = stage_for(day)
        if st:
            out.append((day, st[1]))
        day += timedelta(days=1)
    return out


def next_stage(today=None):
    """The next reminder point from today: what "Run now" sends in the demo."""
    return stage_for(schedule(today, 1)[0][0])


def template_draft(a, stage_words):
    first = a.student.user.first_name
    due = deadline()
    opener = f"Thank you for the {money(a.paid)} paid so far." if a.paid > 0 else "We have no payment from you yet this session."
    if "after" in stage_words:
        ask = (f"The deadline was {due:%-d %B}. Please pay the {money(a.balance)} balance or ask the Bursary "
               "about instalments, so your exam registration isn't held.")
    elif stage_words == "on the deadline":
        ask = f"Today is the deadline for the {money(a.balance)} balance."
    else:
        ask = f"The {money(a.balance)} balance is due by {due:%A %-d %B}."
    return f"Fee reminder, {first}: {opener} {ask} Paid already? Show your receipt at the Bursary."


def draft(a, stage_words):
    """(text, source). Claude words it when a key is set; otherwise the template does."""
    from ai.assistants import call_model, model_enabled

    if model_enabled():
        text = call_model(
            "You write short, polite school-fee reminders for students of a Nigerian university faculty. "
            "At most 230 characters, plain English, warm, no threats, no emoji. Use the exact amounts and date given. "
            "Start with 'Fee reminder, <first name>:'.",
            [{"role": "user", "content": (
                f"First name: {a.student.user.first_name}. Paid so far: {money(a.paid)}. Balance: {money(a.balance)}. "
                f"Deadline: {deadline():%A %-d %B %Y}. This reminder goes out {stage_words}. "
                "If they have paid already they can show the receipt at the Bursary.")}],
            max_tokens=200,
        )
        if isinstance(text, str) and text.strip().startswith("Fee reminder") and len(text.strip()) <= 255:
            return text.strip(), "Claude"
    return template_draft(a, stage_words), "Template"


def link_for(slug):
    return f"{reverse('services:fees')}?{LINK_KEY}={slug}"


def run(today=None, stage=None, at=None):
    """Send one stage's reminders to everyone who owes and hasn't had that one. Returns (stage words, sent)."""
    stage = stage or stage_for(today or timezone.localdate())
    if not stage:
        return None, 0
    slug, words = stage
    link = link_for(slug)
    already = set(Notification.objects.filter(kind=Notification.Kind.REMINDER, link=link).values_list("user_id", flat=True))
    made = []
    for a in accounts():
        if a.balance <= 0 or a.student.user_id in already:
            continue
        text, _ = draft(a, words)
        made.append(Notification(user=a.student.user, kind=Notification.Kind.REMINDER, message=text[:255], link=link,
                                 created_at=at or timezone.now()))
    Notification.objects.bulk_create(made)  # in-app only: no e-mail, no SMS
    return words, len(made)


def history():
    """Reminders sent so far, newest stage first: [{'words', 'sent', 'read', 'at'}]."""
    rows = {}
    for n in Notification.objects.filter(kind=Notification.Kind.REMINDER, link__contains=f"?{LINK_KEY}=").order_by("created_at"):
        slug = n.link.split(f"{LINK_KEY}=")[-1]
        r = rows.setdefault(slug, {"slug": slug, "sent": 0, "read": 0, "at": n.created_at})
        r["sent"] += 1
        r["read"] += int(n.is_read)
    out = []
    for slug, r in rows.items():
        days = int(slug[2:])
        r["words"] = ("on the deadline" if days == 0 else
                      f"{days} day{'s' if days != 1 else ''} {'before' if slug[1] == '-' else 'after'} the deadline")
        out.append(r)
    return sorted(out, key=lambda r: r["at"], reverse=True)


def backfill(today=None):
    """For the demo data: send the reminders that would already have gone out this session, at their own dates."""
    today = today or timezone.localdate()
    day = deadline() - timedelta(days=max(BEFORE_DEADLINE))
    tz = timezone.get_current_timezone()
    while day < today:
        st = stage_for(day)
        if st:
            run(stage=st, at=timezone.make_aware(datetime.combine(day, time(8, 0)), tz))
        day += timedelta(days=1)

"""Early warning signals (FR9, section 3.1.4).

Three explainable signals per student per course: attendance below the
minimum, missed assignments, and a CA average below the pass mark. One
signal gives an amber flag and two or more a red flag. The lecturer decides
what to do; the system only points.
"""

from dataclasses import dataclass, field

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone

from .models import AssessmentScore, Assignment, ClassSession, Enrolment, Submission


@dataclass
class Standing:
    enrolment: Enrolment
    held: int = 0
    attended: int = 0
    missed: list = field(default_factory=list)
    ca_percent: float | None = None
    signals: list = field(default_factory=list)

    @property
    def student(self):
        return self.enrolment.student

    @property
    def attendance_percent(self):
        return round(self.attended / self.held * 100) if self.held else None

    @property
    def classes_needed(self):
        """Classes in a row the student must attend to get back to the minimum."""
        target = settings.EARLY_WARNING["attendance_min_percent"] / 100
        if not self.held or self.attended / self.held >= target:
            return 0
        n = 0
        while (self.attended + n) / (self.held + n) < target:
            n += 1
        return n

    @property
    def flag(self):
        return "red" if len(self.signals) >= 2 else "amber" if self.signals else "clear"


def standings(offering, students=None):
    rules = settings.EARLY_WARNING
    now = timezone.now()
    held = ClassSession.objects.filter(
        offering=offering, status__in=[ClassSession.Status.HELD, ClassSession.Status.MOVED], ends_at__lt=now
    ).count()
    enrolments = Enrolment.objects.filter(offering=offering).select_related("student__user")
    if students is not None:
        enrolments = enrolments.filter(student__in=students)
    attended = dict(
        enrolments.annotate(
            n=Count("student__attendance", filter=Q(student__attendance__class_session__offering=offering))
        ).values_list("pk", "n")
    )
    past_due = list(Assignment.objects.filter(offering=offering, due_at__lt=now))
    submitted = set(Submission.objects.filter(assignment__in=past_due).values_list("assignment_id", "student_id"))
    scores = {}
    for s in AssessmentScore.objects.filter(enrolment__in=enrolments):
        scores.setdefault(s.enrolment_id, []).append(s.percent)

    out = []
    for e in enrolments:
        st = Standing(enrolment=e, held=held, attended=attended.get(e.pk, 0))
        st.missed = [a for a in past_due if (a.pk, e.student_id) not in submitted]
        if e.pk in scores:
            st.ca_percent = round(sum(scores[e.pk]) / len(scores[e.pk]))
        if st.attendance_percent is not None and st.attendance_percent < rules["attendance_min_percent"]:
            st.signals.append(f"Attendance {st.attendance_percent}%")
        if len(st.missed) >= rules["missed_assignments"]:
            st.signals.append(f"{len(st.missed)} assignments missed")
        if st.ca_percent is not None and st.ca_percent < rules["ca_pass_percent"]:
            st.signals.append(f"CA average {st.ca_percent}%")
        out.append(st)
    order = {"red": 0, "amber": 1, "clear": 2}
    out.sort(key=lambda s: (order[s.flag], s.attendance_percent or 0))
    return out

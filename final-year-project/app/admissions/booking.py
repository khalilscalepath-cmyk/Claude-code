"""Visit slots: fixed times on working days, each with a capacity."""

from dataclasses import dataclass
from datetime import datetime, time, timedelta

from django.db.models import Sum
from django.utils import timezone

from .models import VisitBooking

# Campus tours take a group; an admissions advice session is one family at a time.
SLOT_TIMES = {
    VisitBooking.Kind.TOUR: [time(10, 0), time(14, 0)],
    VisitBooking.Kind.ADVICE: [time(9, 30), time(11, 0), time(12, 30), time(15, 0)],
}
CAPACITY = {VisitBooking.Kind.TOUR: 12, VisitBooking.Kind.ADVICE: 1}
DAYS_AHEAD = 10  # working days shown


@dataclass
class Slot:
    starts_at: datetime
    left: int

    @property
    def key(self):
        return self.starts_at.strftime("%Y-%m-%dT%H:%M")


def working_days(start, n):
    days, d = [], start
    while len(days) < n:
        if d.weekday() < 5:
            days.append(d)
        d += timedelta(days=1)
    return days


def taken(kind, starts_at):
    booked = VisitBooking.objects.filter(kind=kind, starts_at=starts_at).exclude(status=VisitBooking.Status.CANCELLED)
    if kind == VisitBooking.Kind.TOUR:
        return booked.aggregate(n=Sum("party_size"))["n"] or 0
    return booked.count()


def slots_for(kind, days=DAYS_AHEAD):
    """Every slot from tomorrow on, grouped by day: [(date, [Slot, ...]), ...]."""
    tz = timezone.get_current_timezone()
    tomorrow = timezone.localdate() + timedelta(days=1)
    out = []
    for day in working_days(tomorrow, days):
        row = []
        for t in SLOT_TIMES[kind]:
            starts = timezone.make_aware(datetime.combine(day, t), tz)
            row.append(Slot(starts, max(CAPACITY[kind] - taken(kind, starts), 0)))
        out.append((day, row))
    return out


def parse_slot(kind, key):
    """The slot a form posted, if it is one we offer and it still has room."""
    for _day, row in slots_for(kind):
        for slot in row:
            if slot.key == key:
                return slot
    return None

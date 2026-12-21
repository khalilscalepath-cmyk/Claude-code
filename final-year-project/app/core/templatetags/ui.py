"""Small template helpers shared by every page."""

import re
from functools import lru_cache
from pathlib import Path

from django import template
from django.utils import timezone
from django.utils.html import escape
from django.utils.safestring import mark_safe

register = template.Library()

ICON_DIR = Path(__file__).resolve().parent.parent / "icons"
_INNER = re.compile(r"<svg[^>]*>(.*)</svg>", re.S)


@lru_cache(maxsize=None)
def _icon_body(name):
    path = ICON_DIR / f"{name}.svg"
    if not path.exists():
        return ""
    match = _INNER.search(path.read_text())
    return match.group(1).strip() if match else ""


@register.simple_tag
def icon(name, size=18, cls=""):
    """Inline a Lucide icon so it takes the text colour around it."""
    body = _icon_body(name)
    return mark_safe(
        f'<svg aria-hidden="true" class="shrink-0 {escape(cls)}" width="{int(size)}" '
        f'height="{int(size)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        f'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">{body}</svg>'
    )


@register.filter
def days_left(value):
    """Plain countdown wording: 'Due today', '1 day left', '4 days left', '2 days late'."""
    if not value:
        return ""
    today = timezone.localdate()
    due = value.date() if hasattr(value, "date") else value
    if hasattr(value, "tzinfo") and value.tzinfo is not None:
        due = timezone.localtime(value).date()
    delta = (due - today).days
    if delta == 0:
        return "Due today"
    if delta == 1:
        return "1 day left"
    if delta > 1:
        return f"{delta} days left"
    late = -delta
    return "1 day late" if late == 1 else f"{late} days late"


@register.filter
def urgency(value):
    """Return a tone name for a due date: late, soon (within 4 days) or later."""
    if not value:
        return "later"
    today = timezone.localdate()
    due = timezone.localtime(value).date() if getattr(value, "tzinfo", None) else value
    delta = (due - today).days
    if delta < 0:
        return "late"
    if delta <= 4:
        return "soon"
    return "later"

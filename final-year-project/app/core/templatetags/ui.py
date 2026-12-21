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


@register.filter
def naira(value):
    """₦650,000.00 with a proper minus sign for credits."""
    if value is None or value == "":
        return ""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return value
    sign = "−" if v < 0 else ""
    return f"{sign}₦{abs(v):,.2f}"


@register.filter
def short_naira(value):
    try:
        v = float(value)
    except (TypeError, ValueError):
        return value
    if abs(v) >= 1_000_000:
        return f"₦{v / 1_000_000:.1f}m".replace(".0m", "m")
    if abs(v) >= 1000:
        return f"₦{v / 1000:,.0f}k"
    return f"₦{v:,.0f}"


_BOLD = re.compile(r"\*\*(.+?)\*\*")
_ITAL = re.compile(r"(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\*)")
_CODE = re.compile(r"`([^`]+)`")


def _inline(text):
    text = escape(text)
    text = _CODE.sub(r"<code>\1</code>", text)
    text = _BOLD.sub(r"<strong>\1</strong>", text)
    return _ITAL.sub(r"<em>\1</em>", text)


@register.filter
def minimd(text):
    """A small, safe Markdown subset for AI answers: paragraphs, lists, quotes, bold, italics, code."""
    if not text:
        return ""
    blocks, out = [b for b in re.split(r"\n\s*\n", text.strip())], []
    for block in blocks:
        lines = block.splitlines()
        if all(re.match(r"\s*[-*•] ", l) for l in lines):
            out.append("<ul>" + "".join(f"<li>{_inline(re.sub(r'^\s*[-*•] ', '', l))}</li>" for l in lines) + "</ul>")
        elif all(re.match(r"\s*\d+[.)] ", l) for l in lines):
            out.append("<ol>" + "".join(f"<li>{_inline(re.sub(r'^\s*\d+[.)] ', '', l))}</li>" for l in lines) + "</ol>")
        elif all(l.startswith(">") for l in lines):
            body = " ".join(l.lstrip("> ").strip() for l in lines)
            out.append(f'<blockquote class="my-1 border-l-2 border-ochre-500 bg-sheet-2 px-3 py-2 text-ink-2">{_inline(body)}</blockquote>')
        else:
            out.append("<p>" + "<br>".join(_inline(l) for l in lines) + "</p>")
    return mark_safe("".join(out))


@register.filter
def flag_tone(flag):
    return {"red": "late", "amber": "soon"}.get(flag, "ok")


@register.simple_tag
def percent_of(part, whole):
    try:
        return round(float(part) / float(whole) * 100)
    except (TypeError, ValueError, ZeroDivisionError):
        return 0


@register.simple_tag
def empty_state(icon_name, title, sub=""):
    """A quiet, centred empty state with an icon, used wherever a list has nothing in it yet."""
    sub_html = f'<p class="empty-sub">{escape(sub)}</p>' if sub else ""
    return mark_safe(
        f'<div class="empty"><span class="empty-icon">{icon(icon_name, 19)}</span>'
        f'<p class="empty-title">{escape(title)}</p>{sub_html}</div>'
    )


@register.filter
def dept(code):
    """CSS class for a course code's department prefix, so SEN, CSC and CYB courses read apart."""
    prefix = str(code or "").split(" ")[0].upper()
    return f"dept dept-{prefix}" if prefix in {"SEN", "CSC", "CYB", "IFT"} else "dept dept-SEN"


@register.simple_tag
def field(bound, label=None, help="", placeholder="", cls=""):
    """A labelled form field in the app's style, with its error under it."""
    widget = bound.field.widget
    attrs = {"class": f"field {cls}".strip()}
    input_type = getattr(widget, "input_type", "")
    if input_type in {"checkbox", "file", "radio"}:
        attrs = {"class": cls} if cls else {}
    if placeholder:
        attrs["placeholder"] = placeholder
    if input_type == "date":
        pass
    if widget.__class__.__name__ == "Textarea":
        attrs.setdefault("rows", 3)
    html = bound.as_widget(attrs=attrs)
    lab = escape(label if label is not None else bound.label)
    req = "" if bound.field.required else ' <span class="font-normal text-ink-3">(optional)</span>'
    err = "".join(f'<p class="field-error">{escape(e)}</p>' for e in bound.errors)
    help = help or bound.help_text
    hlp = f'<p class="form-help !mt-1">{escape(help)}</p>' if help else ""
    return mark_safe(f'<div><label class="label" for="{bound.id_for_label}">{lab}{req}</label>{html}{hlp}{err}</div>')


@register.filter
def getfield(form, name):
    return form[name]


@register.filter
def platform(url):
    """The meeting platform's name for a class link: Zoom, Google Meet, Microsoft Teams or Jitsi Meet."""
    from academics.online import platform_of

    return platform_of(url)[0]


@register.filter
def platform_key(url):
    from academics.online import platform_of

    return platform_of(url)[1]

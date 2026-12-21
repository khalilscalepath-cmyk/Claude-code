from django.conf import settings
from django.urls import NoReverseMatch, reverse

# Every link in the sidebar, with the roles that see it. A link whose page
# is not built yet shows as "soon" instead of breaking.
NAV = {
    "student": [
        ("Overview", "layout-dashboard", "core:home"),
        ("Upcoming", "clock-3", "academics:upcoming"),
        ("My courses", "graduation-cap", "academics:courses"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("Timetable", "calendar-days", "academics:timetable"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Meetings", "video", "comms:meetings"),
        ("Attendance", "scan-qr-code", "academics:attendance_mine"),
        ("Study assistant", "book-open-text", "ai:study"),
        ("Library", "library-big", "academics:library"),
        ("Fees", "wallet", "services:fees"),
        ("Complaints", "flag", "services:my_tickets"),
    ],
    "lecturer": [
        ("Overview", "layout-dashboard", "core:home"),
        ("My courses", "graduation-cap", "academics:courses"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("Timetable", "calendar-days", "academics:timetable"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Meetings", "video", "comms:meetings"),
        ("Assignments", "clipboard-check", "academics:assignments"),
        ("Attendance", "scan-qr-code", "academics:attendance_sessions"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Library", "library-big", "academics:library"),
        ("Tickets", "flag", "services:crm"),
    ],
    "staff": [
        ("Overview", "layout-dashboard", "core:home"),
        ("CRM inbox", "inbox", "services:crm"),
        ("Admissions leads", "school", "services:leads"),
        ("Fee records", "wallet", "services:fee_records"),
        ("Knowledge base", "book-open-text", "ai:knowledge"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Announcements", "megaphone", "comms:announcements"),
    ],
    "admin": [
        ("Overview", "layout-dashboard", "core:home"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("CRM inbox", "inbox", "services:crm"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Fee records", "wallet", "services:fee_records"),
        ("Knowledge base", "book-open-text", "ai:knowledge"),
        ("Library", "library-big", "academics:library"),
        ("People and data", "users", "core:people"),
    ],
}


def _href(name):
    try:
        return reverse(name)
    except NoReverseMatch:
        return None


def navigation(request):
    context = {"MIU_SESSION": settings.MIU_SESSION, "MIU_SEMESTER": settings.MIU_SEMESTER}
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return context
    path = request.path
    items = []
    for label, icon_name, url_name in NAV.get(user.role, []):
        href = _href(url_name)
        current = bool(href) and (path == href if href == "/" else path.startswith(href))
        items.append({"label": label, "icon": icon_name, "href": href, "current": current})
    # Only the most specific match is current, so /crm/leads/ does not also light up /crm/.
    matches = [i for i in items if i["current"]]
    if len(matches) > 1:
        best = max(matches, key=lambda i: len(i["href"]))
        for i in matches:
            i["current"] = i is best
    if user.is_office_staff:
        office = user.office_staff.office.name
        hide = set()
        if office != "Bursary":
            hide.add("Fee records")
        if office != "Admissions":
            hide.add("Admissions leads")
        items = [i for i in items if i["label"] not in hide]
    context["nav_items"] = items
    context["unread_notifications"] = user.notifications.filter(is_read=False).count()
    return context

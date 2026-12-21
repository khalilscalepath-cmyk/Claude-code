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
        ("Attendance", "scan-qr-code", "attendance:mine"),
        ("Study assistant", "book-open-text", "ai:study"),
        ("Library", "library-big", "library:index"),
        ("Fees", "wallet", "fees:statement"),
        ("Complaints", "flag", "crm:my_tickets"),
    ],
    "lecturer": [
        ("Overview", "layout-dashboard", "core:home"),
        ("My courses", "graduation-cap", "academics:courses"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("Timetable", "calendar-days", "academics:timetable"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Assignments", "clipboard-check", "academics:assignments"),
        ("Attendance", "scan-qr-code", "attendance:sessions"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Library", "library-big", "library:index"),
        ("Complaints", "flag", "crm:inbox"),
    ],
    "staff": [
        ("Overview", "layout-dashboard", "core:home"),
        ("CRM inbox", "inbox", "crm:inbox"),
        ("Admissions leads", "school", "crm:leads"),
        ("Fee records", "wallet", "fees:records"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Announcements", "megaphone", "comms:announcements"),
    ],
    "admin": [
        ("Overview", "layout-dashboard", "core:home"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("CRM inbox", "inbox", "crm:inbox"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Fee records", "wallet", "fees:records"),
        ("Library", "library-big", "library:index"),
        ("People and data", "users", "admin:index"),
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
    context["nav_items"] = items
    return context

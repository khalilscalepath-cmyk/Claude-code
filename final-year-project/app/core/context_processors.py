from django.conf import settings
from django.urls import NoReverseMatch, reverse

# Every link in the sidebar, with the roles that see it. A link whose page
# is not built yet shows as "soon" instead of breaking.
NAV = {
    "student": [
        ("Overview", "layout-dashboard", "core:home"),
        ("Upcoming", "clock-3", "academics:upcoming"),
        ("§", "Learning", None),
        ("My courses", "graduation-cap", "academics:courses"),
        ("Timetable", "calendar-days", "academics:timetable"),
        ("Online classes", "monitor-play", "academics:online"),
        ("Attendance", "scan-qr-code", "academics:attendance_mine"),
        ("Study assistant", "book-open-text", "ai:study"),
        ("Library", "library-big", "academics:library"),
        ("§", "Talk", None),
        ("Announcements", "megaphone", "comms:announcements"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Meetings", "video", "comms:meetings"),
        ("§", "Services", None),
        ("Fees", "wallet", "services:fees"),
        ("Complaints", "flag", "services:my_tickets"),
        ("Refer a friend", "user-plus", "admissions:refer"),
    ],
    "lecturer": [
        ("Overview", "layout-dashboard", "core:home"),
        ("§", "Teaching", None),
        ("My courses", "graduation-cap", "academics:courses"),
        ("Teaching load", "briefcase", "academics:teaching_load"),
        ("Timetable", "calendar-days", "academics:timetable"),
        ("Online classes", "monitor-play", "academics:online"),
        ("Assignments", "clipboard-check", "academics:assignments"),
        ("Attendance", "scan-qr-code", "academics:attendance_sessions"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Library", "library-big", "academics:library"),
        ("§", "Talk", None),
        ("Announcements", "megaphone", "comms:announcements"),
        ("Messages", "messages-square", "comms:inbox"),
        ("Meetings", "video", "comms:meetings"),
        ("§", "Services", None),
        ("Tickets", "flag", "services:crm"),
    ],
    "staff": [
        ("Overview", "layout-dashboard", "core:home"),
        ("§", "Office", None),
        ("CRM inbox", "inbox", "services:crm"),
        ("Applications", "file-check", "admissions:home"),
        ("Admissions leads", "school", "services:leads"),
        ("Fee records", "wallet", "services:fee_records"),
        ("Fee reminders", "bell-ring", "services:fee_reminders"),
        ("Knowledge base", "book-open-text", "ai:knowledge"),
        ("§", "Talk", None),
        ("Messages", "messages-square", "comms:inbox"),
        ("Announcements", "megaphone", "comms:announcements"),
    ],
    "admin": [
        ("Overview", "layout-dashboard", "core:home"),
        ("§", "Faculty", None),
        ("People and data", "users", "core:people"),
        ("Courses and lecturers", "user-cog", "academics:assign"),
        ("Teaching load", "briefcase", "academics:teaching_load"),
        ("Early warning", "triangle-alert", "academics:early_warning"),
        ("Library", "library-big", "academics:library"),
        ("Announcements", "megaphone", "comms:announcements"),
        ("§", "Offices", None),
        ("CRM inbox", "inbox", "services:crm"),
        ("Applications", "file-check", "admissions:home"),
        ("Fee records", "wallet", "services:fee_records"),
        ("Fee reminders", "bell-ring", "services:fee_reminders"),
        ("Knowledge base", "book-open-text", "ai:knowledge"),
    ],
}


# The public pages, for parents, visitors and applicants. No login needed.
PUBLIC_NAV = [
    ("Ask the desk", "ai:visit"),
    ("Apply", "admissions:apply"),
    ("Book a visit", "admissions:visit"),
    ("Refer someone", "admissions:refer"),
    ("Track an application", "admissions:status"),
]


def _href(name):
    try:
        return reverse(name)
    except NoReverseMatch:
        return None


def navigation(request):
    context = {"MIU_SESSION": settings.MIU_SESSION, "MIU_SEMESTER": settings.MIU_SEMESTER, "public_nav": PUBLIC_NAV}
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return context
    path = request.path
    items = []
    for label, icon_name, url_name in NAV.get(user.role, []):
        if label == "§":
            items.append({"heading": icon_name, "label": "", "current": False, "href": ""})
            continue
        href = _href(url_name)
        current = bool(href) and (path == href if href == "/" else path.startswith(href))
        items.append({"label": label, "icon": icon_name, "href": href, "current": current})
    # Only the most specific match is current, so /crm/leads/ does not also light up /crm/.
    matches = [i for i in items if i["current"] and i["href"]]
    if len(matches) > 1:
        best = max(matches, key=lambda i: len(i["href"]))
        for i in matches:
            i["current"] = i is best
    if user.is_office_staff:
        office = user.office_staff.office.name
        hide = set()
        if office != "Bursary":
            hide.update({"Fee records", "Fee reminders"})
        if office != "Admissions":
            hide.update({"Admissions leads", "Applications"})
        items = [i for i in items if i["label"] not in hide]
    # Drop a group heading with nothing under it.
    items = [it for k, it in enumerate(items)
             if not it.get("heading") or (k + 1 < len(items) and not items[k + 1].get("heading"))]
    context["nav_items"] = items
    context["unread_notifications"] = user.notifications.filter(is_read=False).count()
    return context

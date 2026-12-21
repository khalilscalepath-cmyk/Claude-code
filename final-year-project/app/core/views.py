from django.contrib.auth.decorators import login_required
from django.shortcuts import render
from django.utils import timezone


def greeting():
    hour = timezone.localtime().hour
    if hour < 12:
        return "Good morning"
    if hour < 16:
        return "Good afternoon"
    return "Good evening"


@login_required
def home(request):
    """Each role lands on its own overview."""
    template = {
        "student": "core/home_student.html",
        "lecturer": "core/home_lecturer.html",
        "staff": "core/home_staff.html",
        "admin": "core/home_admin.html",
    }.get(request.user.role, "core/home_student.html")
    return render(request, template, {"greeting": greeting(), "today": timezone.localdate()})


@login_required
def design(request):
    """Reference page for the design system, kept with the code it documents."""
    colours = [
        ("bg-forest-800", "Faculty green", "Navigation, primary buttons, things that are done"),
        ("bg-ochre-500", "Ochre", "Due soon, amber flags, the current page marker"),
        ("bg-brick-600", "Brick", "Overdue, red flags, balances owed"),
        ("bg-dusk-700", "Dusk blue", "Online classes and meeting links"),
        ("bg-paper", "Paper", "The page behind everything"),
        ("bg-sheet", "Sheet", "Panels and tables"),
        ("bg-ink", "Ink", "Body text"),
    ]
    return render(request, "core/design.html", {"colours": colours})

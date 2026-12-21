"""A student's personal referral code, worked out from their name and matric number."""

import re

from accounts.models import Student


def code_for(user):
    """AMINA101 for Amina Bello, MIU/23/CMP/SEN/101."""
    if not getattr(user, "is_student", False) or not hasattr(user, "student"):
        return ""
    digits = re.sub(r"\D", "", user.student.matric_no.split("/")[-1])[-3:]
    first = re.sub(r"[^A-Za-z]", "", user.first_name).upper()[:8]
    return f"{first}{digits}"


def student_for_code(code):
    code = (code or "").strip().upper()
    if not code:
        return None
    for s in Student.objects.select_related("user"):
        if code_for(s.user) == code:
            return s.user
    return None

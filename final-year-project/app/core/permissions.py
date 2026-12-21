from functools import wraps

from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied


def role_required(*roles):
    """Allow a view only for the given roles (FR2). Everyone else gets a 403."""

    def decorator(view):
        @wraps(view)
        @login_required
        def wrapper(request, *args, **kwargs):
            if request.user.role not in roles:
                raise PermissionDenied
            return view(request, *args, **kwargs)

        return wrapper

    return decorator


def offerings_for(user):
    """The course offerings a user may see: enrolled for students, taught for lecturers, all for admin."""
    from academics.models import CourseOffering

    qs = CourseOffering.objects.select_related("course", "lecturer__user")
    if user.is_student:
        return qs.filter(enrolments__student__user=user)
    if user.is_lecturer:
        return qs.filter(lecturer__user=user)
    if user.is_faculty_admin:
        return qs
    return qs.none()

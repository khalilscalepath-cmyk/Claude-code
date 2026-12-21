from django.contrib.auth.backends import ModelBackend

from .models import User


class MIULoginBackend(ModelBackend):
    """Sign in with a matric number, a staff number or an e-mail address."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        if not username or not password:
            return None
        ident = username.strip()
        user = (
            User.objects.filter(student__matric_no__iexact=ident).first()
            or User.objects.filter(lecturer__staff_no__iexact=ident).first()
            or User.objects.filter(email__iexact=ident).first()
        )
        if user is None:
            User().set_password(password)  # same work as a real check, against timing attacks
            return None
        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None

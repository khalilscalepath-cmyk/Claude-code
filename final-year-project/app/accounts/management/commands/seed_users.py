from django.core.management.base import BaseCommand

from accounts.models import User
from accounts.views import DEMO_PASSWORD

PEOPLE = [
    # username, first, last, role, title
    ("MIU/23/CMP/SEN/101", "Amina", "Bello", "student", ""),
    ("MIU/STF/CMP/014", "Ibrahim", "Musa", "lecturer", "Dr."),
    ("MIU/STF/BUR/003", "Ngozi", "Okafor", "staff", "Mrs."),
    ("MIU/STF/ADM/001", "Faculty", "Administrator", "admin", ""),
]


class Command(BaseCommand):
    help = "Create the four demo accounts shown on the login page."

    def handle(self, *args, **options):
        for username, first, last, role, title in PEOPLE:
            user, created = User.objects.update_or_create(
                username=username,
                defaults={"first_name": first, "last_name": last, "role": role, "title": title,
                          "is_staff": role == "admin", "is_superuser": role == "admin"},
            )
            user.set_password(DEMO_PASSWORD)
            user.save()
            self.stdout.write(f"{'created' if created else 'updated'} {username} ({role})")

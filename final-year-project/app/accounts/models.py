from django.contrib.auth.models import AbstractUser
from django.core.validators import RegexValidator
from django.db import models


class User(AbstractUser):
    """One account for every person who logs in.

    Students log in with their matriculation number and staff with their
    staff number, so the username accepts the slashes those numbers use
    (for example MIU/23/CMP/SEN/101).
    """

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        LECTURER = "lecturer", "Lecturer"
        STAFF = "staff", "Office staff"
        ADMIN = "admin", "Administrator"

    username = models.CharField(
        "matric or staff number",
        max_length=40,
        unique=True,
        validators=[
            RegexValidator(
                r"^[A-Za-z0-9/._-]+$",
                "Use letters, numbers and / . _ - only.",
            )
        ],
        error_messages={"unique": "An account with that number already exists."},
    )
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    title = models.CharField(max_length=20, blank=True, help_text="Dr., Prof., Mrs. and so on")
    phone = models.CharField(max_length=20, blank=True)

    class Meta:
        ordering = ["last_name", "first_name"]

    def __str__(self):
        return self.display_name

    @property
    def display_name(self):
        name = f"{self.first_name} {self.last_name}".strip() or self.username
        return f"{self.title} {name}".strip()

    @property
    def initials(self):
        letters = (self.first_name[:1] + self.last_name[:1]).upper()
        return letters or self.username[:2].upper()

    @property
    def is_student(self):
        return self.role == self.Role.STUDENT

    @property
    def is_lecturer(self):
        return self.role == self.Role.LECTURER

    @property
    def is_office_staff(self):
        return self.role == self.Role.STAFF

    @property
    def is_faculty_admin(self):
        return self.role == self.Role.ADMIN

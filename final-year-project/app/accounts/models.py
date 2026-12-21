"""Accounts and roles (chapter three, Table 3.3 rows 1 to 6).

Every person who signs in has one row in `users`. Students, lecturers and
office staff each have a profile table keyed on the same id, so the
matriculation and staff numbers are stored once, in their own tables.
"""

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **fields):
        if not email:
            raise ValueError("Every account needs an e-mail address.")
        user = self.model(email=self.normalize_email(email).lower(), **fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **fields):
        fields.setdefault("role", User.Role.ADMIN)
        fields.setdefault("full_name", "Faculty Administrator")
        return self.create_user(email, password, **fields)


class User(AbstractBaseUser):
    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        LECTURER = "lecturer", "Lecturer"
        STAFF = "staff", "Office staff"
        ADMIN = "admin", "Administrator"

    id = models.BigAutoField(primary_key=True, db_column="user_id")
    full_name = models.CharField(max_length=120)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # AbstractBaseUser adds password (stored as a salted hash) and last_login.

    objects = UserManager()
    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "users"
        ordering = ["full_name"]

    def __str__(self):
        return self.full_name

    # Django admin is open to administrators only.
    @property
    def is_staff(self):
        return self.role == self.Role.ADMIN

    @property
    def is_superuser(self):
        return self.role == self.Role.ADMIN

    def has_perm(self, perm, obj=None):
        return self.is_active and self.role == self.Role.ADMIN

    def has_module_perms(self, app_label):
        return self.is_active and self.role == self.Role.ADMIN

    # Helpers for templates
    @property
    def display_name(self):
        return self.full_name

    @property
    def first_name(self):
        parts = self.full_name.replace("Dr. ", "").replace("Prof. ", "").replace("Mrs. ", "").replace("Mr. ", "").replace("Mal. ", "").split()
        return parts[0] if parts else self.full_name

    @property
    def initials(self):
        parts = [p for p in self.full_name.split() if not p.endswith(".")]
        return "".join(p[0] for p in parts[:2]).upper() or "?"

    @property
    def login_id(self):
        """The number this person signs in with, shown under their name."""
        if self.role == self.Role.STUDENT and hasattr(self, "student"):
            return self.student.matric_no
        if self.role == self.Role.LECTURER and hasattr(self, "lecturer"):
            return self.lecturer.staff_no
        return self.email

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


class Department(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="department_id")
    name = models.CharField(max_length=80, unique=True)

    class Meta:
        db_table = "departments"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Student(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, db_column="student_id")
    matric_no = models.CharField(max_length=30, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, db_column="department_id")
    level = models.PositiveSmallIntegerField(help_text="100, 200, 300 or 400")

    class Meta:
        db_table = "students"
        ordering = ["matric_no"]

    def __str__(self):
        return f"{self.user.full_name} ({self.matric_no})"


class Lecturer(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, db_column="lecturer_id")
    staff_no = models.CharField(max_length=30, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, db_column="department_id")
    office_location = models.CharField(max_length=80, blank=True)

    class Meta:
        db_table = "lecturers"
        ordering = ["user__full_name"]

    def __str__(self):
        return self.user.full_name


class Office(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="office_id")
    name = models.CharField(max_length=80, unique=True)
    email = models.EmailField(blank=True)
    head_user = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="offices_headed", db_column="head_user_id"
    )

    class Meta:
        db_table = "offices"
        ordering = ["name"]

    def __str__(self):
        return self.name


class OfficeStaff(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, related_name="office_staff", db_column="user_id")
    office = models.ForeignKey(Office, on_delete=models.PROTECT, related_name="staff", db_column="office_id")

    class Meta:
        db_table = "office_staff"
        verbose_name_plural = "office staff"

    def __str__(self):
        return f"{self.user.full_name}, {self.office.name}"

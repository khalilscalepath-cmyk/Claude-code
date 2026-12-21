"""Academic tracking (Table 3.3 rows 7 to 10 and 17 to 21)."""

import hashlib
import hmac
import time

from django.conf import settings
from django.db import models
from django.utils import timezone

from accounts.models import Department, Lecturer, Student, User


class Course(models.Model):
    class Semester(models.TextChoices):
        FIRST = "first", "First"
        SECOND = "second", "Second"

    id = models.BigAutoField(primary_key=True, db_column="course_id")
    course_code = models.CharField(max_length=12, unique=True)
    title = models.CharField(max_length=120)
    credit_units = models.PositiveSmallIntegerField()
    level = models.PositiveSmallIntegerField()
    semester = models.CharField(max_length=6, choices=Semester.choices)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, db_column="department_id")

    class Meta:
        db_table = "courses"
        ordering = ["course_code"]

    def __str__(self):
        return f"{self.course_code} {self.title}"


class CourseOffering(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="offering_id")
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="offerings", db_column="course_id")
    lecturer = models.ForeignKey(Lecturer, on_delete=models.PROTECT, related_name="offerings", db_column="lecturer_id")
    academic_session = models.CharField(max_length=9, help_text="For example 2026/2027")

    class Meta:
        db_table = "course_offerings"
        ordering = ["course__course_code"]
        constraints = [
            models.UniqueConstraint(fields=["course", "academic_session"], name="one_offering_per_session")
        ]

    def __str__(self):
        return f"{self.course.course_code} ({self.academic_session})"

    @property
    def code(self):
        return self.course.course_code

    def enrolled_students(self):
        return Student.objects.filter(enrolments__offering=self).select_related("user")


class Enrolment(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="enrolment_id")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="enrolments", db_column="student_id")
    offering = models.ForeignKey(CourseOffering, on_delete=models.CASCADE, related_name="enrolments", db_column="offering_id")

    class Meta:
        db_table = "enrolments"
        constraints = [models.UniqueConstraint(fields=["student", "offering"], name="enrol_once")]

    def __str__(self):
        return f"{self.student.matric_no} in {self.offering}"


class ClassSession(models.Model):
    class Mode(models.TextChoices):
        PHYSICAL = "physical", "Physical"
        ONLINE = "online", "Online"

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        MOVED = "moved", "Moved"
        CANCELLED = "cancelled", "Cancelled"
        HELD = "held", "Held"

    id = models.BigAutoField(primary_key=True, db_column="class_session_id")
    offering = models.ForeignKey(CourseOffering, on_delete=models.CASCADE, related_name="class_sessions", db_column="offering_id")
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    mode = models.CharField(max_length=8, choices=Mode.choices, default=Mode.PHYSICAL)
    venue = models.CharField(max_length=60, blank=True)
    meeting_link = models.URLField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SCHEDULED)

    class Meta:
        db_table = "class_sessions"
        ordering = ["starts_at"]

    def __str__(self):
        return f"{self.offering.code} {timezone.localtime(self.starts_at):%a %d %b %H:%M}"

    # QR attendance (FR8): the token is an HMAC of the session id and the
    # current 15-second window, so it cannot be guessed and expires by itself.
    @staticmethod
    def _window(at=None):
        return int((at or time.time()) // settings.QR_WINDOW_SECONDS)

    def qr_token(self, window=None):
        window = self._window() if window is None else window
        msg = f"{self.pk}:{window}".encode()
        return hmac.new(settings.SECRET_KEY.encode(), msg, hashlib.sha256).hexdigest()[:16]

    def token_is_current(self, token):
        now = self._window()
        # Accept the previous window too, so a scan that starts just before the
        # code changes still works. That gives a code at most 30 seconds of life.
        return any(hmac.compare_digest(token, self.qr_token(w)) for w in (now, now - 1))

    @property
    def is_running(self):
        now = timezone.now()
        return self.starts_at <= now <= self.ends_at


class Assignment(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="assignment_id")
    offering = models.ForeignKey(CourseOffering, on_delete=models.CASCADE, related_name="assignments", db_column="offering_id")
    title = models.CharField(max_length=140)
    instructions = models.TextField()
    due_at = models.DateTimeField()
    max_score = models.PositiveSmallIntegerField(default=10)

    class Meta:
        db_table = "assignments"
        ordering = ["due_at"]

    def __str__(self):
        return f"{self.offering.code}: {self.title}"


class Submission(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="submission_id")
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name="submissions", db_column="assignment_id")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="submissions", db_column="student_id")
    file_path = models.FileField(upload_to="submissions/%Y/", blank=True)
    submitted_at = models.DateTimeField(default=timezone.now)
    score = models.DecimalField(max_digits=5, decimal_places=1, null=True, blank=True)
    feedback = models.TextField(blank=True)

    class Meta:
        db_table = "submissions"
        ordering = ["-submitted_at"]
        constraints = [models.UniqueConstraint(fields=["assignment", "student"], name="submit_once")]

    @property
    def is_late(self):
        return self.submitted_at > self.assignment.due_at


class AssessmentScore(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="score_id")
    enrolment = models.ForeignKey(Enrolment, on_delete=models.CASCADE, related_name="scores", db_column="enrolment_id")
    assessment_name = models.CharField(max_length=60)
    score = models.DecimalField(max_digits=5, decimal_places=1)
    max_score = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "assessment_scores"
        ordering = ["assessment_name"]

    @property
    def percent(self):
        return float(self.score) / self.max_score * 100 if self.max_score else 0


class AttendanceRecord(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="attendance_id")
    class_session = models.ForeignKey(ClassSession, on_delete=models.CASCADE, related_name="attendance", db_column="class_session_id")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="attendance", db_column="student_id")
    scanned_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "attendance_records"
        constraints = [models.UniqueConstraint(fields=["class_session", "student"], name="scan_once")]


class LibraryItem(models.Model):
    class ItemType(models.TextChoices):
        PAST_QUESTION = "past_question", "Past question"
        PAST_PROJECT = "past_project", "Past project"

    id = models.BigAutoField(primary_key=True, db_column="item_id")
    item_type = models.CharField(max_length=14, choices=ItemType.choices)
    course = models.ForeignKey(Course, null=True, blank=True, on_delete=models.SET_NULL, db_column="course_id")
    title = models.CharField(max_length=200)
    author_name = models.CharField(max_length=120, blank=True)
    year = models.PositiveSmallIntegerField()
    file_path = models.FileField(upload_to="library/", blank=True)
    uploaded_by = models.ForeignKey(User, on_delete=models.PROTECT, db_column="uploaded_by")

    class Meta:
        db_table = "library_items"
        ordering = ["-year", "title"]

    def __str__(self):
        return self.title

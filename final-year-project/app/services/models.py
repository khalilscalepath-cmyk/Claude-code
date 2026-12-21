"""Student services (Table 3.3 rows 22 to 25)."""

from datetime import timedelta

from django.db import models
from django.utils import timezone

from accounts.models import Office, Student, User


class FeeItem(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="fee_item_id")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="fee_items", db_column="student_id")
    academic_session = models.CharField(max_length=9)
    description = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "fee_items"
        ordering = ["academic_session", "id"]


class Payment(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="payment_id")
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="payments", db_column="student_id")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    receipt_no = models.CharField(max_length=30, unique=True)
    paid_on = models.DateField()
    recorded_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="payments_recorded", db_column="recorded_by")

    class Meta:
        db_table = "payments"
        ordering = ["paid_on"]


class Ticket(models.Model):
    """Complaints, enquiries and admissions leads share one inbox (FR12)."""

    class Category(models.TextChoices):
        COMPLAINT = "complaint", "Complaint"
        ENQUIRY = "enquiry", "Enquiry"
        CALLBACK = "callback", "Call-back request"
        ADMISSIONS = "admissions", "Admissions lead"

    class Status(models.TextChoices):
        NEW = "new", "New"
        IN_PROGRESS = "in_progress", "In progress"
        RESOLVED = "resolved", "Resolved"

    # Working days a ticket of each category may wait for a first reply.
    RESPONSE_DAYS = {"complaint": 3, "enquiry": 2, "callback": 1, "admissions": 2}

    id = models.BigAutoField(primary_key=True, db_column="ticket_id")
    raised_by = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="tickets_raised", db_column="raised_by"
    )
    contact_name = models.CharField(max_length=120, blank=True)
    contact_phone = models.CharField(max_length=20, blank=True)
    category = models.CharField(max_length=10, choices=Category.choices)
    subject = models.CharField(max_length=160)
    office = models.ForeignKey(Office, on_delete=models.PROTECT, related_name="tickets", db_column="office_id")
    assigned_to = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="tickets_assigned", db_column="assigned_to"
    )
    status = models.CharField(max_length=11, choices=Status.choices, default=Status.NEW)
    is_anonymous = models.BooleanField(default=False)
    due_at = models.DateTimeField()
    escalated = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "tickets"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.reference} {self.subject}"

    @property
    def reference(self):
        return f"TKT-{self.pk:04d}" if self.pk else "TKT-new"

    @staticmethod
    def add_working_days(start, days):
        current = start
        while days > 0:
            current += timedelta(days=1)
            if current.weekday() < 5:
                days -= 1
        return current

    def save(self, *args, **kwargs):
        if not self.due_at:
            start = self.created_at or timezone.now()
            self.due_at = self.add_working_days(start, self.RESPONSE_DAYS.get(self.category, 3))
        super().save(*args, **kwargs)

    @property
    def is_overdue(self):
        return self.status != self.Status.RESOLVED and timezone.now() > self.due_at

    @property
    def requester(self):
        if self.is_anonymous:
            return "Anonymous student"
        if self.raised_by:
            return self.raised_by.full_name
        return self.contact_name or "Visitor"


class TicketReply(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="reply_id")
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name="replies", db_column="ticket_id")
    author = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, db_column="author_id")
    body = models.TextField()
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "ticket_replies"
        ordering = ["created_at"]

"""Communication (Table 3.3 rows 11 to 16)."""

from django.db import models
from django.utils import timezone

from academics.models import CourseOffering
from accounts.models import User


class Announcement(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="announcement_id")
    author = models.ForeignKey(User, on_delete=models.PROTECT, related_name="announcements", db_column="author_id")
    offering = models.ForeignKey(
        CourseOffering, null=True, blank=True, on_delete=models.CASCADE, related_name="announcements",
        db_column="offering_id", help_text="Leave empty for a faculty-wide notice",
    )
    title = models.CharField(max_length=140)
    body = models.TextField()
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "announcements"
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Notification(models.Model):
    class Kind(models.TextChoices):
        ANNOUNCEMENT = "announcement", "Announcement"
        CLASS_CHANGE = "class_change", "Class change"
        ASSIGNMENT = "assignment", "Assignment"
        REMINDER = "reminder", "Reminder"
        GRADE = "grade", "Grade"
        MESSAGE = "message", "Message"
        MEETING = "meeting", "Meeting"
        TICKET = "ticket", "Ticket"

    id = models.BigAutoField(primary_key=True, db_column="notification_id")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications", db_column="user_id")
    kind = models.CharField(max_length=14, choices=Kind.choices)
    message = models.CharField(max_length=255)
    link = models.CharField(max_length=200, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]


class Conversation(models.Model):
    class Kind(models.TextChoices):
        CHANNEL = "channel", "Course channel"
        DIRECT = "direct", "Direct message"

    id = models.BigAutoField(primary_key=True, db_column="conversation_id")
    kind = models.CharField(max_length=8, choices=Kind.choices)
    offering = models.OneToOneField(
        CourseOffering, null=True, blank=True, on_delete=models.CASCADE, related_name="channel", db_column="offering_id"
    )
    created_at = models.DateTimeField(default=timezone.now)
    members = models.ManyToManyField(User, through="ConversationMember", related_name="conversations")

    class Meta:
        db_table = "conversations"

    def add_member(self, user):
        ConversationMember.objects.get_or_create(conversation=self, user=user)

    def title_for(self, user):
        if self.kind == self.Kind.CHANNEL and self.offering:
            return f"{self.offering.course.course_code} {self.offering.course.title}"
        other = self.members.exclude(pk=user.pk).first()
        return other.full_name if other else "Direct message"


class ConversationMember(models.Model):
    pk = models.CompositePrimaryKey("conversation_id", "user_id")
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, db_column="conversation_id")
    user = models.ForeignKey(User, on_delete=models.CASCADE, db_column="user_id")
    joined_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "conversation_members"


class Message(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="message_id")
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages", db_column="conversation_id")
    sender = models.ForeignKey(User, on_delete=models.PROTECT, related_name="messages_sent", db_column="sender_id")
    body = models.TextField()
    sent_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "messages"
        ordering = ["sent_at"]


class Meeting(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Requested"
        CONFIRMED = "confirmed", "Confirmed"
        DECLINED = "declined", "Declined"
        CANCELLED = "cancelled", "Cancelled"

    id = models.BigAutoField(primary_key=True, db_column="meeting_id")
    organiser = models.ForeignKey(User, on_delete=models.CASCADE, related_name="meetings_organised", db_column="organiser_id")
    invitee = models.ForeignKey(User, on_delete=models.CASCADE, related_name="meetings_invited", db_column="invitee_id")
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    room_link = models.URLField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)

    class Meta:
        db_table = "meetings"
        ordering = ["starts_at"]

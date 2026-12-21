"""AI assistance (Table 3.3 rows 26 and 27)."""

from django.db import models
from django.utils import timezone

from academics.models import CourseOffering
from accounts.models import Office, User


class Document(models.Model):
    class SourceType(models.TextChoices):
        COURSE_MATERIAL = "course_material", "Course material"
        KNOWLEDGE_BASE = "knowledge_base", "Knowledge base article"

    id = models.BigAutoField(primary_key=True, db_column="document_id")
    source_type = models.CharField(max_length=15, choices=SourceType.choices)
    offering = models.ForeignKey(
        CourseOffering, null=True, blank=True, on_delete=models.CASCADE, related_name="documents", db_column="offering_id"
    )
    office = models.ForeignKey(Office, null=True, blank=True, on_delete=models.CASCADE, related_name="documents", db_column="office_id")
    title = models.CharField(max_length=160)
    file_path = models.FileField(upload_to="documents/", blank=True)
    approved_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, db_column="approved_by")
    uploaded_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "documents"
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.title


class DocumentChunk(models.Model):
    id = models.BigAutoField(primary_key=True, db_column="chunk_id")
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="chunks", db_column="document_id")
    chunk_text = models.TextField()
    # In the pilot this holds a pgvector embedding. The demo stores a
    # normalised term-frequency vector as JSON for keyword search instead.
    embedding = models.JSONField(default=dict)

    class Meta:
        db_table = "document_chunks"

"""Public admissions: applications with documents, campus visit bookings and referrals.

These four tables extend the chapter three design (Table 3.3) for the public side
of the platform. Nobody needs an account to apply, book a visit or refer someone.
"""

from django.db import models
from django.utils import timezone

PROGRAMME_CHOICES = [
    ("B.Sc. Software Engineering", "B.Sc. Software Engineering"),
    ("B.Sc. Computer Science", "B.Sc. Computer Science"),
    ("B.Sc. Cyber Security", "B.Sc. Cyber Security"),
    ("B.Sc. Information Technology", "B.Sc. Information Technology"),
]


class Referral(models.Model):
    """Someone recommends the faculty to a friend or relative. A student's own code links their referrals."""

    class Status(models.TextChoices):
        NEW = "new", "New"
        CONTACTED = "contacted", "Contacted"
        APPLIED = "applied", "Applied"

    class Relationship(models.TextChoices):
        SIBLING = "sibling", "Brother or sister"
        CHILD = "child", "Son or daughter"
        RELATIVE = "relative", "Other relative"
        FRIEND = "friend", "Friend"
        OTHER = "other", "Someone else"

    referral_id = models.BigAutoField(primary_key=True)
    reference = models.CharField(max_length=16, unique=True, blank=True)
    referrer_name = models.CharField(max_length=120)
    referrer_contact = models.CharField(max_length=120, help_text="Phone number or e-mail")
    referrer_user = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL,
                                      related_name="referrals_made")
    friend_name = models.CharField(max_length=120)
    friend_phone = models.CharField(max_length=20)
    friend_email = models.EmailField(blank=True)
    relationship = models.CharField(max_length=10, choices=Relationship.choices)
    programme = models.CharField(max_length=60, choices=PROGRAMME_CHOICES, blank=True)
    note = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.NEW)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "referrals"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.reference:
            self.reference = f"REF-{self.pk:04d}"
            super().save(update_fields=["reference"])

    def __str__(self):
        return f"{self.reference} {self.referrer_name} → {self.friend_name}"


class Application(models.Model):
    """An application for admission, made on the public page with no account."""

    class Status(models.TextChoices):
        SUBMITTED = "submitted", "Received"
        REVIEW = "review", "Being reviewed"
        DOCUMENTS = "documents", "Documents needed"
        OFFER = "offer", "Provisional offer"
        DECLINED = "declined", "Not successful"

    class EntryMode(models.TextChoices):
        UTME = "utme", "UTME (100 level)"
        DIRECT = "direct", "Direct entry (200 level)"
        TRANSFER = "transfer", "Transfer from another university"

    STEPS = [Status.SUBMITTED, Status.REVIEW, Status.OFFER]

    application_id = models.BigAutoField(primary_key=True)
    reference = models.CharField(max_length=20, unique=True, blank=True)
    full_name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20)
    date_of_birth = models.DateField()
    state_of_origin = models.CharField(max_length=40)
    programme = models.CharField(max_length=60, choices=PROGRAMME_CHOICES)
    entry_mode = models.CharField(max_length=10, choices=EntryMode.choices, default=EntryMode.UTME)
    jamb_reg_no = models.CharField("JAMB registration number", max_length=20, blank=True)
    jamb_score = models.PositiveSmallIntegerField("UTME score", null=True, blank=True)
    olevel_results = models.JSONField(default=dict, blank=True, help_text="Subject → grade")
    guardian_name = models.CharField(max_length=120, blank=True)
    guardian_phone = models.CharField(max_length=20, blank=True)
    referral = models.ForeignKey(Referral, null=True, blank=True, on_delete=models.SET_NULL, related_name="applications")
    referred_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="applications_referred")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SUBMITTED)
    applicant_message = models.TextField(blank=True, help_text="What the applicant sees on the status page")
    staff_note = models.TextField(blank=True, help_text="Only Admissions staff see this")
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "applications"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.reference:
            self.reference = f"MIU-APP-{self.created_at:%Y}-{self.pk:04d}"
            super().save(update_fields=["reference"])

    @property
    def credits(self):
        return [s for s, g in self.olevel_results.items() if g in {"A1", "B2", "B3", "C4", "C5", "C6"}]

    @property
    def missing_documents(self):
        have = {d.kind for d in self.documents.all()}
        return [label for kind, label in ApplicationDocument.Kind.choices
                if kind in ApplicationDocument.REQUIRED and kind not in have]

    def __str__(self):
        return f"{self.reference} {self.full_name}"


class ApplicationDocument(models.Model):
    class Kind(models.TextChoices):
        OLEVEL = "olevel", "O'level result (WAEC, NECO or NABTEB)"
        JAMB = "jamb", "UTME result slip"
        BIRTH = "birth", "Birth certificate or age declaration"
        PHOTO = "photo", "Passport photograph"
        OTHER = "other", "Other document"

    REQUIRED = {"olevel", "birth", "photo"}

    document_id = models.BigAutoField(primary_key=True)
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    file = models.FileField(upload_to="applications/%Y/")
    original_name = models.CharField(max_length=200)
    size_bytes = models.PositiveIntegerField(default=0)
    uploaded_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "application_documents"
        ordering = ["kind"]


class VisitBooking(models.Model):
    """A campus tour or an admissions advice session, booked into a fixed slot."""

    class Kind(models.TextChoices):
        TOUR = "tour", "Campus tour"
        ADVICE = "advice", "Admissions advice"

    class Status(models.TextChoices):
        BOOKED = "booked", "Booked"
        ATTENDED = "attended", "Attended"
        CANCELLED = "cancelled", "Cancelled"

    booking_id = models.BigAutoField(primary_key=True)
    reference = models.CharField(max_length=16, unique=True, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    starts_at = models.DateTimeField()
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    party_size = models.PositiveSmallIntegerField(default=1)
    programme = models.CharField(max_length=60, choices=PROGRAMME_CHOICES, blank=True)
    note = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.BOOKED)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "visit_bookings"
        ordering = ["starts_at"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.reference:
            self.reference = f"VIS-{self.pk:04d}"
            super().save(update_fields=["reference"])

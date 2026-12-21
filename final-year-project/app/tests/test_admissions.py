"""Tests for the public side (apply, book a visit, refer) and the admissions office view."""

import shutil
import tempfile
from datetime import date

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings

from accounts.models import User
from admissions import booking
from admissions.models import Application, Referral, VisitBooking
from admissions.referrals import code_for
from comms.models import Notification

PASSWORD = "miuconnect"
MEDIA = tempfile.mkdtemp(prefix="miu-test-media-")
PNG = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
       b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")


def png(name="scan.png"):
    return SimpleUploadedFile(name, PNG, content_type="image/png")


@override_settings(ANTHROPIC_API_KEY="", ALLOWED_HOSTS=["testserver"], MEDIA_ROOT=MEDIA)
class AdmissionsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)
        cls.amina = User.objects.get(student__matric_no="MIU/23/CMP/SEN/101")

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def application_data(self, **extra):
        data = {
            "full_name": "Hauwa Sani", "email": "hauwa.sani@example.com", "phone": "08031234567",
            "date_of_birth": "2007-03-14", "state_of_origin": "Kano", "programme": "B.Sc. Software Engineering",
            "entry_mode": "utme", "jamb_reg_no": "202612345678AB", "jamb_score": "241",
            "guardian_name": "Sani Musa", "guardian_phone": "08039876543", "agree": "on",
        }
        for i, (s, g) in enumerate([("English", "B3"), ("Mathematics", "A1"), ("Physics", "B2"),
                                    ("Chemistry", "C4"), ("Biology", "C5")]):
            data[f"subject_{i}"], data[f"grade_{i}"] = s, g
        data.update(extra)
        return data

    def test_apply_with_documents_and_track_by_number(self):
        r = self.client.post("/apply/", self.application_data(olevel_doc=png("waec.png"), birth_doc=png(), photo_doc=png("me.png")))
        app = Application.objects.get(email="hauwa.sani@example.com")
        self.assertRedirects(r, f"/apply/done/{app.reference}/")
        self.assertEqual(app.documents.count(), 3)
        self.assertEqual(app.missing_documents, [])
        self.assertEqual(app.olevel_results["Mathematics"], "A1")
        self.assertTrue(Notification.objects.filter(message__contains=app.reference).exists())
        # Anyone with the number and date of birth can check where it stands, nobody else.
        page = self.client.get("/apply/status/", {"reference": app.reference, "date_of_birth": "2007-03-14"})
        self.assertContains(page, "Application received")
        wrong = self.client.get("/apply/status/", {"reference": app.reference, "date_of_birth": "2007-03-15"})
        self.assertContains(wrong, "couldn&#x27;t find")

    def test_apply_needs_english_and_maths(self):
        data = self.application_data(subject_0="Economics", grade_0="B3")
        r = self.client.post("/apply/", data)
        self.assertEqual(r.status_code, 200)
        self.assertFalse(Application.objects.filter(email="hauwa.sani@example.com").exists())

    def test_upload_missing_document_moves_application_back_to_review(self):
        self.client.post("/apply/", self.application_data(olevel_doc=png(), birth_doc=png()))
        app = Application.objects.get(email="hauwa.sani@example.com")
        self.assertEqual(app.missing_documents, ["Passport photograph"])
        app.status = Application.Status.DOCUMENTS
        app.save()
        self.client.get("/apply/status/", {"reference": app.reference, "date_of_birth": "2007-03-14"})
        self.client.post("/apply/status/upload/", {"kind": "photo", "file": png("passport.png")})
        app.refresh_from_db()
        self.assertEqual(app.status, Application.Status.REVIEW)

    def test_referral_code_links_the_applicant_to_the_student(self):
        code = code_for(self.amina)
        self.assertEqual(code, "AMINA101")
        self.client.post("/apply/", self.application_data(ref=code))
        app = Application.objects.get(email="hauwa.sani@example.com")
        self.assertEqual(app.referred_by, self.amina)

    def test_referral_form_then_application_marks_it_applied(self):
        self.client.post("/refer/", {"referrer_name": "Musa Garba", "referrer_contact": "08020000000",
                                     "friend_name": "Hauwa Sani", "friend_phone": "08031234567",
                                     "relationship": "sibling", "programme": "B.Sc. Software Engineering"})
        ref = Referral.objects.get(friend_name="Hauwa Sani")
        self.client.post("/apply/", self.application_data())
        ref.refresh_from_db()
        self.assertEqual(ref.status, Referral.Status.APPLIED)
        self.assertEqual(Application.objects.get(email="hauwa.sani@example.com").referral, ref)

    def test_advice_slot_takes_one_booking_only(self):
        slot = booking.slots_for("advice")[0][1][0]
        form = {"kind": "advice", "slot": slot.key, "name": "Ibrahim Yusuf", "phone": "08051112222",
                "email": "ibrahim@example.com", "party_size": "1", "programme": "B.Sc. Cyber Security"}
        first = self.client.post("/book-a-visit/", form)
        b = VisitBooking.objects.get(name="Ibrahim Yusuf")
        self.assertRedirects(first, f"/book-a-visit/done/{b.reference}/")
        second = self.client.post("/book-a-visit/", {**form, "name": "Someone Else"})
        self.assertContains(second, "just filled up")

    def test_only_admissions_office_sees_applications(self):
        self.client.login(username="MIU/23/CMP/SEN/101", password=PASSWORD)
        self.assertNotEqual(self.client.get("/admissions/").status_code, 200)
        self.client.logout()
        self.client.login(username="admissions@miu.edu.ng", password=PASSWORD)
        self.assertEqual(self.client.get("/admissions/").status_code, 200)

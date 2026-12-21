"""Tests named after the functional requirements in Table 3.4.

Run with:  python manage.py test tests
"""

from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from academics.models import Assignment, AttendanceRecord, ClassSession, CourseOffering, Submission
from academics.warnings import standings
from accounts.models import Student, User
from ai.assistants import Receptionist, StudyAssistant
from comms.models import Notification
from core.management.commands.run_jobs import escalate_tickets, send_reminders
from services.models import Ticket
from services.views import fee_statement_for

PASSWORD = "miuconnect"


@override_settings(ANTHROPIC_API_KEY="", ALLOWED_HOSTS=["testserver"])
class MIUConnectTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)
        cls.amina = Student.objects.get(matric_no="MIU/23/CMP/SEN/101")
        cls.sen403 = CourseOffering.objects.get(course__course_code="SEN 403")
        cls.csc401 = CourseOffering.objects.get(course__course_code="CSC 401")

    def login(self, ident):
        self.assertTrue(self.client.login(username=ident, password=PASSWORD))

    # FR1 and FR2 --------------------------------------------------------
    def test_fr1_login_with_matric_staff_number_or_email(self):
        for ident in ("MIU/23/CMP/SEN/101", "MIU/STF/CMP/014", "bursary@miu.edu.ng"):
            self.assertTrue(self.client.login(username=ident, password=PASSWORD), ident)
            self.client.logout()
        self.assertFalse(self.client.login(username="MIU/23/CMP/SEN/101", password="wrong"))

    def test_fr2_students_cannot_open_office_pages(self):
        self.login("MIU/23/CMP/SEN/101")
        for url in ("/crm/", "/fees/records/", "/early-warning/", "/people/"):
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_fr2_lecturer_sees_only_own_courses(self):
        self.login("MIU/STF/CMP/021")  # teaches SEN 403 only
        self.assertEqual(self.client.get(f"/courses/{self.sen403.pk}/").status_code, 200)
        self.assertEqual(self.client.get(f"/courses/{self.csc401.pk}/").status_code, 403)

    def test_fr2_office_staff_see_only_their_office_tickets(self):
        self.login("bursary@miu.edu.ng")
        other = Ticket.objects.exclude(office__name="Bursary").first()
        self.assertEqual(self.client.get(f"/crm/{other.pk}/").status_code, 404)

    # FR3 and FR4 --------------------------------------------------------
    def test_fr3_announcement_notifies_every_enrolled_student(self):
        self.login("MIU/STF/CMP/021")
        before = Notification.objects.filter(kind="announcement").count()
        self.client.post("/announcements/", {"offering": self.sen403.pk, "title": "Lab moved", "body": "Lab 3 today."})
        self.assertEqual(Notification.objects.filter(kind="announcement").count() - before, self.sen403.enrolments.count())

    def test_fr4_class_moved_online_gets_link_and_notifies(self):
        self.login("MIU/STF/CMP/021")
        cs = ClassSession.objects.filter(offering=self.sen403, starts_at__gt=timezone.now(), mode="physical").first()
        self.client.post(f"/classes/{cs.pk}/change/", {"mode": "online", "venue": "", "meeting_link": "", "status": "scheduled"})
        cs.refresh_from_db()
        self.assertEqual((cs.mode, cs.status), ("online", "moved"))
        self.assertTrue(cs.meeting_link.startswith("https://meet.jit.si/"))
        self.assertTrue(Notification.objects.filter(kind="class_change", user=self.amina.user).exists())

    # FR7 ----------------------------------------------------------------
    def test_fr7_reminders_at_4_days_1_day_and_due_day_only_once(self):
        Notification.objects.filter(kind="reminder").delete()
        # Due at 23:59 local time, so the test gives the same answer at any hour of the day.
        end_of_today = timezone.localtime().replace(hour=23, minute=59, second=0, microsecond=0)
        for days in (4, 1, 0, 2):
            Assignment.objects.create(offering=self.sen403, title=f"Reminder test {days}", instructions="x",
                                      due_at=end_of_today + timedelta(days=days))
        send_reminders()
        titles = set(Notification.objects.filter(kind="reminder", user=self.amina.user).values_list("message", flat=True))
        self.assertTrue(any("Reminder test 4" in t for t in titles))
        self.assertTrue(any("Reminder test 1" in t for t in titles))
        self.assertTrue(any("Reminder test 0" in t for t in titles))
        self.assertFalse(any("Reminder test 2" in t for t in titles))
        count = Notification.objects.filter(kind="reminder").count()
        send_reminders()
        self.assertEqual(Notification.objects.filter(kind="reminder").count(), count)

    def test_fr7_no_reminder_after_submission(self):
        a = Assignment.objects.create(offering=self.sen403, title="Submitted early", instructions="x",
                                      due_at=timezone.now() + timedelta(days=1, hours=1))
        Submission.objects.create(assignment=a, student=self.amina)
        send_reminders()
        self.assertFalse(Notification.objects.filter(user=self.amina.user, message__contains="Submitted early").exists())

    # FR8 ----------------------------------------------------------------
    def test_fr8_qr_code_accepted_now_and_rejected_after_it_expires(self):
        cs = ClassSession.objects.filter(offering=self.sen403).last()
        AttendanceRecord.objects.filter(class_session=cs, student=self.amina).delete()
        token = cs.qr_token()
        self.assertTrue(cs.token_is_current(token))
        self.login("MIU/23/CMP/SEN/101")
        self.client.get(f"/attendance/scan/{cs.pk}/{token}/")
        self.assertTrue(AttendanceRecord.objects.filter(class_session=cs, student=self.amina).exists())
        with mock.patch("academics.models.time.time", return_value=__import__("time").time() + 45):
            self.assertFalse(cs.token_is_current(token))

    def test_fr8_one_scan_per_student_per_class(self):
        cs = ClassSession.objects.filter(offering=self.sen403).last()
        self.login("MIU/23/CMP/SEN/101")
        self.client.get(f"/attendance/scan/{cs.pk}/{cs.qr_token()}/")
        self.client.get(f"/attendance/scan/{cs.pk}/{cs.qr_token()}/")
        self.assertEqual(AttendanceRecord.objects.filter(class_session=cs, student=self.amina).count(), 1)

    # FR9 ----------------------------------------------------------------
    def test_fr9_amber_for_one_signal_red_for_two(self):
        rows = {s.student.user.full_name: s for s in standings(self.csc401)}
        self.assertEqual(rows["Amina Bello"].flag, "amber")  # attendance only
        self.assertEqual(rows["Chinedu Obi"].flag, "red")
        for s in rows.values():
            self.assertEqual(s.flag, "red" if len(s.signals) >= 2 else "amber" if s.signals else "clear")

    # FR11 ---------------------------------------------------------------
    def test_fr11_balance_is_fees_minus_payments(self):
        st = fee_statement_for(self.amina)
        self.assertEqual(st["charged"], Decimal("720000"))
        self.assertEqual(st["paid"], Decimal("550000"))
        self.assertEqual(st["balance"], Decimal("170000"))

    # FR12 ---------------------------------------------------------------
    def test_fr12_ticket_deadline_and_escalation(self):
        t = Ticket.objects.create(category="complaint", subject="Old", office=self.amina.user.tickets_raised.first().office,
                                  raised_by=self.amina.user, created_at=timezone.now() - timedelta(days=10), due_at=None)
        self.assertLess(t.due_at, timezone.now())
        escalate_tickets()
        t.refresh_from_db()
        self.assertTrue(t.escalated)

    # FR13 ---------------------------------------------------------------
    def test_fr13_study_assistant_names_sources_and_guards_assignments(self):
        sa = StudyAssistant(self.sen403)
        r = sa.answer("What is regression testing?")
        self.assertIsNone(r["assignment"])
        self.assertTrue(r["sources"])
        r = sa.answer("Write the boundary value test cases for the 75% attendance rule")
        self.assertIsNotNone(r["assignment"])
        self.assertIn("won't give the answer", r["text"])

    # FR14 ---------------------------------------------------------------
    def test_fr14_receptionist_refuses_student_records_and_hands_over(self):
        rc = Receptionist()
        for q in ("What is my son's CGPA?", "Has she paid her fees? MIU/23/CMP/SEN/105", "result of Amina Bello"):
            self.assertEqual(rc.answer(q)["kind"], "private", q)
        self.assertEqual(rc.answer("Do you have a swimming pool?")["kind"], "handover")
        self.assertEqual(rc.answer("What are your office hours?")["kind"], "answer")

    # FR15 ---------------------------------------------------------------
    def test_fr15_advisor_booking_creates_admissions_lead(self):
        self.client.post("/visit/advisor/", {"interests": ["programming"], "credits": ["English", "Mathematics", "Physics", "Chemistry", "Biology"]})
        self.client.post("/visit/advisor/book/", {"name": "Test Applicant", "phone": "08011112222",
                                                  "date": (timezone.localdate() + timedelta(days=3)).isoformat(), "kind": "visit"})
        t = Ticket.objects.get(contact_name="Test Applicant")
        self.assertEqual(t.category, "admissions")
        self.assertIn("Recommended", t.replies.first().body)

    # Every page renders ---------------------------------------------------
    def test_every_main_page_renders_for_each_role(self):
        pages = {
            "MIU/23/CMP/SEN/101": ["/", "/upcoming/", "/courses/", "/timetable/", "/announcements/", "/meetings/",
                                   "/attendance/", "/study/", "/library/", "/fees/", "/complaints/", "/notifications/"],
            "MIU/STF/CMP/014": ["/", "/courses/", "/assignments/", "/attendance/classes/", "/early-warning/", "/crm/"],
            "bursary@miu.edu.ng": ["/", "/crm/", "/fees/records/", "/knowledge/"],
            "faculty.admin@miu.edu.ng": ["/", "/crm/", "/people/", "/early-warning/"],
        }
        for ident, urls in pages.items():
            self.login(ident)
            for url in urls:
                self.assertEqual(self.client.get(url).status_code, 200, f"{ident} {url}")
            self.client.logout()
        self.assertEqual(self.client.get("/visit/").status_code, 200)

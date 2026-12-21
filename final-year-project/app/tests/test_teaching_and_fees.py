"""Online classes, teaching load, course assignment and automatic fee reminders."""

from datetime import timedelta

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from academics.models import ClassSession, CourseOffering
from accounts.models import Lecturer, Student
from comms.models import Notification
from services import fee_reminders

PASSWORD = "miuconnect"


@override_settings(ANTHROPIC_API_KEY="", ALLOWED_HOSTS=["testserver"], SEND_NOTIFICATION_EMAILS=False)
class TeachingAndFeesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)
        cls.sen403 = CourseOffering.objects.get(course__course_code="SEN 403")

    def login(self, ident):
        self.assertTrue(self.client.login(username=ident, password=PASSWORD))

    def test_lecturer_posts_a_zoom_class_and_students_see_join(self):
        self.login(self.sen403.lecturer.staff_no)
        day = timezone.localdate() + timedelta(days=2)
        r = self.client.post("/classes/online/", {"offering": self.sen403.pk, "day": day.isoformat(), "start": "15:00",
                                                  "end": "16:00", "meeting_link": "https://zoom.us/j/81234567890"})
        self.assertRedirects(r, "/classes/online/")
        cs = ClassSession.objects.get(offering=self.sen403, meeting_link="https://zoom.us/j/81234567890")
        self.assertEqual(cs.mode, "online")
        self.assertTrue(Notification.objects.filter(message__contains="on Zoom", user__student__isnull=False).exists())
        self.client.logout()
        self.login("MIU/23/CMP/SEN/101")
        page = self.client.get("/classes/online/")
        self.assertContains(page, "https://zoom.us/j/81234567890")
        self.assertContains(page, "Join on Zoom")

    def test_only_meeting_platform_links_are_accepted(self):
        self.login(self.sen403.lecturer.staff_no)
        day = timezone.localdate() + timedelta(days=2)
        r = self.client.post("/classes/online/", {"offering": self.sen403.pk, "day": day.isoformat(), "start": "15:00",
                                                  "end": "16:00", "meeting_link": "https://example.com/room"})
        self.assertContains(r, "Use a Zoom, Google Meet")

    def test_lecturer_cannot_post_for_someone_elses_course(self):
        other = CourseOffering.objects.exclude(lecturer=self.sen403.lecturer).first()
        self.login(self.sen403.lecturer.staff_no)
        day = timezone.localdate() + timedelta(days=2)
        self.client.post("/classes/online/", {"offering": other.pk, "day": day.isoformat(), "start": "15:00", "end": "16:00"})
        self.assertFalse(ClassSession.objects.filter(offering=other, starts_at__date=day, starts_at__hour=15).exists())

    def test_teaching_load_lists_the_lecturers_courses(self):
        self.login(self.sen403.lecturer.staff_no)
        page = self.client.get("/teaching-load/")
        self.assertContains(page, "SEN 403")
        self.assertNotContains(page, "CYB 401")

    def test_admin_assigns_a_lecturer_and_both_are_told(self):
        old = self.sen403.lecturer
        new = Lecturer.objects.exclude(pk=old.pk).first()
        self.login("faculty.admin@miu.edu.ng")
        self.client.post("/courses/assign/", {"offering": self.sen403.pk, "lecturer": new.pk})
        self.sen403.refresh_from_db()
        self.assertEqual(self.sen403.lecturer, new)
        self.assertTrue(Notification.objects.filter(user=new.user, message__contains="You now teach SEN 403").exists())
        self.assertTrue(Notification.objects.filter(user=old.user, message__contains="has moved to").exists())

    def test_lecturers_cannot_assign_courses(self):
        self.login(self.sen403.lecturer.staff_no)
        self.assertEqual(self.client.get("/courses/assign/").status_code, 403)

    def test_fee_records_split_paid_part_paid_and_not_paid(self):
        self.login("bursary@miu.edu.ng")
        page = self.client.get("/fees/records/?state=unpaid")
        states = {a.state for a in fee_reminders.accounts()}
        self.assertEqual(states, {"paid", "part", "unpaid"})
        for r in page.context["rows"]:
            self.assertEqual(r["state"], "unpaid")
            self.assertEqual(r["paid"], 0)

    def test_fee_reminders_go_to_everyone_who_owes_once_per_stage_and_in_app_only(self):
        owing = {a.student.user_id for a in fee_reminders.accounts() if a.balance > 0}
        stage = ("d-7", "7 days before the deadline")
        words, n = fee_reminders.run(stage=stage)
        self.assertEqual(n, len(owing))
        sent = Notification.objects.filter(link=fee_reminders.link_for("d-7"))
        self.assertEqual(set(sent.values_list("user_id", flat=True)), owing)
        self.assertTrue(all(m.startswith("Fee reminder,") for m in sent.values_list("message", flat=True)))
        # Running again sends nothing new, and nobody who has paid in full gets one.
        self.assertEqual(fee_reminders.run(stage=stage)[1], 0)
        paid = Student.objects.exclude(user_id__in=owing).first()
        self.assertFalse(sent.filter(user=paid.user).exists())

    def test_fee_reminder_text_uses_the_students_own_balance(self):
        a = next(a for a in fee_reminders.accounts() if a.state == "part")
        text = fee_reminders.template_draft(a, "7 days before the deadline")
        self.assertIn(fee_reminders.money(a.balance), text)
        self.assertIn(fee_reminders.money(a.paid), text)
        self.assertLessEqual(len(text), 255)

    def test_bursary_runs_reminders_from_the_page(self):
        self.login("bursary@miu.edu.ng")
        before = Notification.objects.filter(kind="reminder").count()
        self.client.post("/fees/reminders/")
        self.assertGreater(Notification.objects.filter(kind="reminder").count(), before)

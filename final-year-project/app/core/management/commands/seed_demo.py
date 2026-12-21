"""Fill the database with sample data for the demo.

Dates are worked out from today, so the countdowns, reminders and overdue
tickets look right whenever the demo is run. Everything here is sample
data: no real student record is used.
"""

import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from academics.models import (
    AssessmentScore, Assignment, AttendanceRecord, ClassSession, Course, CourseOffering,
    Enrolment, LibraryItem, Submission,
)
from accounts.models import Department, Lecturer, Office, OfficeStaff, Student, User
from accounts.views import DEMO_PASSWORD
from ai.models import Document
from ai.retrieval import index_document
from comms.models import Announcement, Conversation, Meeting, Message, Notification
from core.seed.texts import COURSE_NOTES, KNOWLEDGE_BASE
from services.models import FeeItem, Payment, Ticket, TicketReply

SESSION = settings.MIU_SESSION
TZ = timezone.get_current_timezone()

STUDENT_NAMES = [
    "Amina Bello", "Chinedu Obi", "Fatima Abubakar", "Oluwaseun Adebayo", "Musa Danjuma",
    "Blessing Akpan", "Ifeoma Nwosu", "Abdulrahman Sani", "Temitope Ogunleye", "Zainab Lawal",
    "Emeka Okonkwo", "Hadiza Ibrahim", "Kehinde Afolabi", "Precious Udoh", "Yakubu Haruna",
    "Ngozi Eze", "Aisha Mohammed", "Samuel Ojo", "Rukayya Usman", "David Ekanem",
    "Maryam Garba", "Tobiloba Bakare", "Ahmad Tijjani", "Chiamaka Ugwu",
]
# How often each student comes to class and hands in work (0 to 1). Most are
# steady; a few are set up to show amber and red flags on the dashboard.
PROFILE = {
    "Chinedu Obi": (0.58, 0.45, 0.45),
    "Musa Danjuma": (0.70, 0.75, 0.55),
    "Blessing Akpan": (0.86, 0.35, 0.50),
    "Yakubu Haruna": (0.66, 0.85, 0.35),
    "Samuel Ojo": (0.80, 0.60, 0.62),
}

COURSES = [
    # code, title, units, lecturer key, meetings (weekday, start hour, hours, venue or None for online)
    ("SEN 401", "Software Project Management", 3, "musa", [(0, 8, 2, "LT 1"), (3, 10, 1, "LT 1")]),
    ("SEN 403", "Software Testing and Quality Assurance", 3, "adeyemi", [(1, 10, 2, "Lab 2"), (4, 9, 1, None)]),
    ("SEN 405", "Human Computer Interaction", 2, "musa", [(2, 12, 2, "Room 104")]),
    ("SEN 407", "Software Architecture and Design Patterns", 3, "eze", [(0, 12, 2, "Room 104"), (2, 9, 1, "Room 104")]),
    ("CSC 401", "Artificial Intelligence", 3, "abdullahi", [(1, 14, 2, "ICT Hall"), (3, 14, 1, "ICT Hall")]),
    ("CYB 401", "Information Security Management", 2, "yusuf", [(4, 11, 2, "Lab 1")]),
]

def online_link(code, day):
    """A Zoom or Google Meet link for a course's online meeting on a day (made up, in the real formats)."""
    if code.startswith("SEN 403") or code.startswith("CYB"):
        return f"https://zoom.us/j/84{abs(hash_code(code)) % 1000:03d}{day:%m%d}61"
    return f"https://meet.google.com/{meet_code(code, day)}"


def hash_code(text):
    return sum(ord(c) * (i + 7) for i, c in enumerate(text))


def meet_code(code, day):
    letters = "abcdefghijkmnopqrstuvwxyz"
    n = hash_code(f"{code}{day:%Y%m%d}")
    out = "".join(letters[(n // (25 ** i)) % 25] for i in range(10))
    return f"{out[:3]}-{out[3:7]}-{out[7:]}"


LECTURERS = {
    "musa": ("Dr. Ibrahim Musa", "MIU/STF/CMP/014", "Software Engineering", "Block C, Room 12"),
    "adeyemi": ("Dr. Funmilayo Adeyemi", "MIU/STF/CMP/021", "Software Engineering", "Block C, Room 9"),
    "eze": ("Mr. Chukwuemeka Eze", "MIU/STF/CMP/033", "Software Engineering", "Block C, Room 15"),
    "abdullahi": ("Mal. Sani Abdullahi", "MIU/STF/CMP/008", "Computer Science", "Block B, Room 4"),
    "yusuf": ("Dr. Halima Yusuf", "MIU/STF/CMP/027", "Cyber Security", "Block B, Room 7"),
}

OFFICES = [
    # office, office e-mail, staff name, staff e-mail, phone
    ("Bursary", "bursary@miu.edu.ng", "Mrs. Ngozi Okafor", "bursary@miu.edu.ng", "08030000101"),
    ("Admissions", "admissions.office@miu.edu.ng", "Mr. Tunde Bakare", "admissions@miu.edu.ng", "08030000102"),
    ("Faculty Office", "computing@miu.edu.ng", "Mal. Yusuf Garba", "faculty.office@miu.edu.ng", "08030000103"),
    ("Registry", "registry@miu.edu.ng", "Mrs. Hauwa Sule", "registry.staff@miu.edu.ng", "08030000104"),
    ("Student Affairs", "studentaffairs@miu.edu.ng", "Ms. Grace Eze", "student.affairs@miu.edu.ng", "08030000105"),
]


def at(day, hour, minute=0):
    return timezone.make_aware(datetime.combine(day, time(hour, minute)), TZ)


class Command(BaseCommand):
    help = "Wipe the demo tables and fill them with sample data."

    def add_arguments(self, parser):
        parser.add_argument("--seed", type=int, default=2026)

    @transaction.atomic
    def handle(self, *args, **opts):
        self.rng = random.Random(opts["seed"])
        self.now = timezone.now()
        self.today = timezone.localdate()
        self.wipe()
        self.people()
        self.academics()
        self.communication()
        self.services()
        self.ai_documents()
        self.online_classes()
        self.admissions()
        self.fee_reminders()
        if opts.get("verbosity", 1):
            self.stdout.write(self.style.SUCCESS("Demo data ready. Password for every account: " + DEMO_PASSWORD))

    # ------------------------------------------------------------------
    def wipe(self):
        from admissions.models import Application, ApplicationDocument, Referral, VisitBooking

        for model in (ApplicationDocument, Application, Referral, VisitBooking):
            model.objects.all().delete()
        for model in (
            TicketReply, Ticket, Payment, FeeItem, Notification, Message, Conversation, Meeting, Announcement,
            AttendanceRecord, Submission, AssessmentScore, Assignment, ClassSession, Enrolment, LibraryItem,
            Document, CourseOffering, Course, OfficeStaff, Office, Student, Lecturer, User, Department,
        ):
            model.objects.all().delete()

    def user(self, name, email, role, phone=""):
        u = User(full_name=name, email=email, role=role, phone=phone)
        # Every demo account shares one password, so hash it once (a hash takes
        # a noticeable fraction of a second, which adds up over 35 accounts).
        if not hasattr(self, "_password_hash"):
            from django.contrib.auth.hashers import make_password
            self._password_hash = make_password(DEMO_PASSWORD)
        u.password = self._password_hash
        u.save()
        return u

    def people(self):
        self.depts = {n: Department.objects.create(name=n) for n in
                      ["Software Engineering", "Computer Science", "Cyber Security", "Information Technology"]}
        self.admin = self.user("Faculty Administrator", "faculty.admin@miu.edu.ng", User.Role.ADMIN)

        self.offices, self.office_staff = {}, {}
        for office, office_email, staff_name, staff_email, phone in OFFICES:
            staff = self.user(staff_name, staff_email, User.Role.STAFF, phone)
            o = Office.objects.create(name=office, email=office_email, head_user=staff)
            OfficeStaff.objects.create(user=staff, office=o)
            self.offices[office], self.office_staff[office] = o, staff

        self.lecturers = {}
        for key, (name, staff_no, dept, room) in LECTURERS.items():
            slug = name.split()[-1].lower()
            u = self.user(name, f"{slug}.{key[:3]}@miu.edu.ng", User.Role.LECTURER)
            self.lecturers[key] = Lecturer.objects.create(
                user=u, staff_no=staff_no, department=self.depts[dept], office_location=room
            )

        self.students = []
        for i, name in enumerate(STUDENT_NAMES, start=101):
            first, last = name.split()[0].lower(), name.split()[-1].lower()
            u = self.user(name, f"{first}.{last}@students.miu.edu.ng", User.Role.STUDENT, f"0806{self.rng.randint(1000000, 9999999)}")
            self.students.append(Student.objects.create(
                user=u, matric_no=f"MIU/23/CMP/SEN/{i}", department=self.depts["Software Engineering"], level=400
            ))
        self.amina = self.students[0]

    def profile(self, student):
        default = (self.rng.uniform(0.84, 0.98), self.rng.uniform(0.85, 1.0), self.rng.uniform(0.6, 0.9))
        return PROFILE.get(student.user.full_name, default)

    # ------------------------------------------------------------------
    def academics(self):
        rng = self.rng
        week_start = self.today - timedelta(days=self.today.weekday())
        first_week = week_start - timedelta(weeks=9)
        last_week = week_start + timedelta(weeks=3)
        self.profiles = {s.pk: self.profile(s) for s in self.students}
        self.offerings = {}

        for code, title, units, lect, meetings in COURSES:
            dept = "Computer Science" if code.startswith("CSC") else "Cyber Security" if code.startswith("CYB") else "Software Engineering"
            course = Course.objects.create(course_code=code, title=title, credit_units=units, level=400,
                                           semester=Course.Semester.FIRST, department=self.depts[dept])
            off = CourseOffering.objects.create(course=course, lecturer=self.lecturers[lect], academic_session=SESSION)
            self.offerings[code] = off
            enrolments = [Enrolment.objects.create(student=s, offering=off) for s in self.students]

            # Timetable: every meeting each week from week 1 to three weeks ahead,
            # skipping the mid-semester break week.
            week = first_week
            while week <= last_week:
                if week != week_start - timedelta(weeks=3):
                    for weekday, hour, hours, venue in meetings:
                        day = week + timedelta(days=weekday)
                        slug = code.replace(" ", "").lower()
                        ClassSession.objects.create(
                            offering=off, starts_at=at(day, hour), ends_at=at(day, hour + hours),
                            mode=ClassSession.Mode.PHYSICAL if venue else ClassSession.Mode.ONLINE,
                            venue=venue or "",
                            meeting_link="" if venue else online_link(code, day),
                            status=ClassSession.Status.HELD if at(day, hour + hours) < self.now else ClassSession.Status.SCHEDULED,
                        )
                week += timedelta(weeks=1)

            # Attendance for classes already held
            for cs in off.class_sessions.filter(status=ClassSession.Status.HELD):
                records = []
                for s in self.students:
                    rate = self.profiles[s.pk][0]
                    if s == self.amina and code == "CSC 401":
                        rate = 0.62  # Amina is behind in one course, to show the 75% rule
                    if rng.random() < rate:
                        records.append(AttendanceRecord(class_session=cs, student=s,
                                                        scanned_at=cs.starts_at + timedelta(minutes=rng.randint(1, 12))))
                AttendanceRecord.objects.bulk_create(records)

            # CA test 1 for everyone
            for e in enrolments:
                ca = self.profiles[e.student_id][2]
                score = max(2, min(20, round(rng.gauss(ca * 20, 2))))
                AssessmentScore.objects.create(enrolment=e, assessment_name="CA test 1", score=Decimal(score), max_score=20)

        self.assignments()
        self.class_changes()
        self.library()

    def assignments(self):
        rng = self.rng
        plan = {
            "SEN 401": [("Work breakdown structure for MIU Connect", -24, 10), ("Risk register for a campus app", -6, 10),
                        ("Sprint plan and Gantt chart", 4, 15)],
            "SEN 403": [("Unit tests for a fee calculator", -17, 10), ("Boundary value test cases for the 75% attendance rule", 1, 10),
                        ("Test plan for a student portal", 9, 20)],
            "SEN 405": [("Heuristic evaluation of the MIU website", -10, 10), ("Personas for a campus app", 0, 10)],
            "SEN 407": [("Layered architecture diagram", -13, 10), ("Observer pattern exercise", 6, 10)],
            "CSC 401": [("A* search by hand", -20, 10), ("Confusion matrix exercise", -3, 10), ("Search problem formulation", 11, 15)],
            "CYB 401": [("CIA triad case study", -15, 10), ("Access control matrix for a faculty system", 2, 10)],
        }
        instructions = {
            "Boundary value test cases for the 75% attendance rule": (
                "The attendance module flags a student whose attendance is below 75%. Using boundary value analysis, "
                "write the test cases you would run on this rule. For each case give the input percentage, the expected "
                "result and the reason you chose it. Submit a PDF."
            ),
        }
        for code, items in plan.items():
            off = self.offerings[code]
            for title, days, max_score in items:
                due = at(self.today + timedelta(days=days), 23, 59)
                a = Assignment.objects.create(
                    offering=off, title=title, max_score=max_score, due_at=due,
                    instructions=instructions.get(title, f"Complete the exercise on {title.lower()} as discussed in class. "
                                                         "Show your working and submit one PDF file."),
                )
                if due > self.now:
                    # Only a few early submissions for work not yet due
                    for s in self.students[3:9]:
                        if rng.random() < 0.5:
                            Submission.objects.create(assignment=a, student=s, submitted_at=self.now - timedelta(hours=rng.randint(2, 40)))
                    continue
                for s in self.students:
                    rate = self.profiles[s.pk][1]
                    if s == self.amina:
                        rate = 1.0
                    if rng.random() < rate:
                        late = rng.random() < 0.12
                        sub_at = due + timedelta(hours=rng.randint(1, 30)) if late else due - timedelta(hours=rng.randint(3, 96))
                        graded = days < -5
                        Submission.objects.create(
                            assignment=a, student=s, submitted_at=sub_at,
                            score=Decimal(min(max_score, max(2, round(rng.gauss(self.profiles[s.pk][2] * max_score + 1, 1.2))))) if graded else None,
                            feedback=rng.choice(["Clear and well organised.", "Good, but explain your reasoning more.",
                                                 "Check the boundary cases again.", "Neat work."]) if graded else "",
                        )

    def class_changes(self):
        # One upcoming class moved online and one cancelled, with announcements below.
        upcoming = ClassSession.objects.filter(starts_at__gt=self.now).order_by("starts_at")
        self.moved = upcoming.filter(offering=self.offerings["SEN 401"], mode="physical").first()
        if self.moved:
            self.moved.mode = ClassSession.Mode.ONLINE
            self.moved.status = ClassSession.Status.MOVED
            self.moved.venue = ""
            self.moved.meeting_link = "https://meet.google.com/tqv-hmrw-pzk"
            self.moved.save()
        self.cancelled = upcoming.filter(offering=self.offerings["SEN 407"]).first()
        if self.cancelled:
            self.cancelled.status = ClassSession.Status.CANCELLED
            self.cancelled.save()

    def library(self):
        uploader = self.office_staff["Faculty Office"]
        for code, off in self.offerings.items():
            for year in (2024, 2025):
                LibraryItem.objects.create(item_type=LibraryItem.ItemType.PAST_QUESTION, course=off.course,
                                           title=f"{code} {off.course.title}, first semester examination {year - 1}/{year}",
                                           author_name="Faculty of Computing", year=year, uploaded_by=uploader)
        projects = [
            ("A web-based hostel allocation system for a private university", "Ibrahim Yahaya", 2025),
            ("Design of an SMS result notification system for parents", "Chioma Anyanwu", 2025),
            ("An online clearance system for final year students", "Abdullahi Musa Bello", 2024),
            ("A mobile timetable reminder application for undergraduates", "Grace Okafor", 2024),
            ("A chatbot for answering admission enquiries", "Sadiq Lawal", 2025),
            ("Development of a library management system with barcode scanning", "Esther Udo", 2023),
            ("A complaint management system for student affairs", "Kabiru Sule", 2023),
        ]
        for title, author, year in projects:
            LibraryItem.objects.create(item_type=LibraryItem.ItemType.PAST_PROJECT, title=title, author_name=author,
                                       year=year, uploaded_by=uploader)

    # ------------------------------------------------------------------
    def communication(self):
        rng = self.rng
        musa = self.lecturers["musa"].user
        faculty = self.office_staff["Faculty Office"]

        def post(author, title, body, offering=None, hours_ago=0):
            return Announcement.objects.create(author=author, offering=offering, title=title, body=body,
                                               created_at=self.now - timedelta(hours=hours_ago))

        post(faculty, "First semester examination timetable is out",
             "The draft timetable for the first semester examinations is now on the Faculty notice board and attached to "
             "this notice. Check your courses and report any clash to the Faculty Office by Friday.", hours_ago=30)
        post(self.office_staff["Bursary"], "Second instalment of school fees",
             "Students paying in two instalments should pay the balance before the first semester examinations. "
             "Your fee statement in MIU Connect shows what is still outstanding.", hours_ago=75)
        if self.moved:
            when = timezone.localtime(self.moved.starts_at)
            post(musa, f"SEN 401 on {when:%A} moves online",
                 f"Our class on {when:%A %d %B} at {when:%H:%M} will hold online because LT 1 is booked for a departmental "
                 "seminar. The meeting link is on the timetable "
                 "and opens ten minutes before the start.", self.offerings["SEN 401"], hours_ago=5)
        if self.cancelled:
            when = timezone.localtime(self.cancelled.starts_at)
            post(self.lecturers["eze"].user, f"No SEN 407 class on {when:%A}",
                 f"I am away at a workshop, so there is no class on {when:%A %d %B}. Use the time for the Observer pattern exercise.",
                 self.offerings["SEN 407"], hours_ago=20)
        post(self.lecturers["adeyemi"].user, "Lab session for unit testing",
             "Bring your laptops on Tuesday. We will write pytest tests for the fee calculator from assignment one.",
             self.offerings["SEN 403"], hours_ago=50)
        post(self.lecturers["abdullahi"].user, "CA test 2 date",
             "CA test 2 for CSC 401 covers search and machine learning basics. It holds in the ICT Hall in two weeks.",
             self.offerings["CSC 401"], hours_ago=100)

        # Course channels with a few messages
        chatter = {
            "SEN 403": [
                (None, "Good morning ma, for the boundary value assignment, do we include values above 100%?"),
                ("lect", "Yes. An input of 101% should be rejected, so it is a valid test case. Say what the system should do."),
                (None, "Thank you ma."),
            ],
            "SEN 401": [
                ("lect", "Remember to bring your work breakdown structures to class. We will review three of them together."),
                (None, "Sir, can we use draw.io for the Gantt chart?"),
                ("lect", "Yes, any tool is fine. Export it as PDF."),
            ],
            "CSC 401": [(None, "Please, is the A* example from week 3 in the notes?"),
                        ("lect", "Yes, it is in the week 3 notes under materials.")],
        }
        for code, off in self.offerings.items():
            conv = Conversation.objects.create(kind=Conversation.Kind.CHANNEL, offering=off)
            conv.add_member(off.lecturer.user)
            for s in self.students:
                conv.add_member(s.user)
            minutes = 60 * 26
            for who, body in chatter.get(code, []):
                sender = off.lecturer.user if who == "lect" else rng.choice(self.students[1:10]).user
                Message.objects.create(conversation=conv, sender=sender, body=body, sent_at=self.now - timedelta(minutes=minutes))
                minutes -= rng.randint(20, 240)

        dm = Conversation.objects.create(kind=Conversation.Kind.DIRECT)
        dm.add_member(self.amina.user)
        dm.add_member(musa)
        for who, body, mins in [
            ("s", "Good afternoon sir. Please, could I see you about my project topic? I want to build a campus communication platform.", 60 * 28),
            ("l", "Good afternoon Amina. Yes. Book a meeting for Thursday afternoon and bring a one-page summary.", 60 * 26),
            ("s", "Thank you sir, I have booked it.", 60 * 25),
        ]:
            Message.objects.create(conversation=dm, sender=self.amina.user if who == "s" else musa, body=body,
                                   sent_at=self.now - timedelta(minutes=mins))

        thursday = self.today + timedelta(days=(3 - self.today.weekday()) % 7 or 7)
        Meeting.objects.create(organiser=self.amina.user, invitee=musa, starts_at=at(thursday, 14), ends_at=at(thursday, 14, 30),
                               room_link=f"https://meet.jit.si/miu-meeting-{thursday:%Y%m%d}-musa-bello",
                               status=Meeting.Status.CONFIRMED)

        # Notifications for the demo student
        for kind, message, link, hours, read in [
            ("class_change", "SEN 401 class moved online. Check the timetable for the link.", "/timetable/", 5, False),
            ("reminder", "Boundary value test cases for the 75% attendance rule is due tomorrow.", "/upcoming/", 3, False),
            ("message", "Dr. Ibrahim Musa replied to you.", "/messages/", 26, True),
            ("grade", "Your Risk register for a campus app has been graded.", "/courses/", 40, True),
        ]:
            Notification.objects.create(user=self.amina.user, kind=kind, message=message, link=link, is_read=read,
                                        created_at=self.now - timedelta(hours=hours))

    # ------------------------------------------------------------------
    def services(self):
        rng = self.rng
        bursar = self.office_staff["Bursary"]
        fees = [("Tuition, 400 level Software Engineering", 650000), ("Departmental fee", 25000),
                ("ICT and e-library fee", 30000), ("Medical fee", 15000)]
        receipt = 4410
        for s in self.students:
            for desc, amount in fees:
                FeeItem.objects.create(student=s, academic_session=SESSION, description=desc, amount=Decimal(amount))
            total = sum(a for _, a in fees)
            if s == self.amina:
                payments = [(400000, 70), (150000, 21)]
            else:
                share = rng.choice([1.0, 1.0, 1.0, 0.6, 0.75, 0.6])
                payments = [(round(total * share, -3), rng.randint(20, 80))]
            for amount, days_ago in payments:
                receipt += rng.randint(3, 40)
                Payment.objects.create(student=s, amount=Decimal(amount), receipt_no=f"RCPT-2026-{receipt:05d}",
                                       paid_on=self.today - timedelta(days=days_ago), recorded_by=bursar)

        # Three students have paid nothing yet, so "not paid" is a real group on the Bursary's fee records.
        Payment.objects.filter(student__in=[self.students[i] for i in (7, 13, 19) if i < len(self.students)]).delete()

        def ticket(category, subject, office, *, by=None, name="", phone="", days_ago=0, status="new", anon=False,
                   replies=(), assigned=True):
            created = self.now - timedelta(days=days_ago, hours=rng.randint(0, 6))
            t = Ticket.objects.create(
                raised_by=by, contact_name=name, contact_phone=phone, category=category, subject=subject,
                office=self.offices[office], status=status, is_anonymous=anon, created_at=created,
                assigned_to=self.office_staff[office] if assigned else None, due_at=None,
            )
            for author, body, hours in replies:
                TicketReply.objects.create(ticket=t, author=author, body=body, created_at=created + timedelta(hours=hours))
            return t

        amina = self.amina.user
        ticket("complaint", "CSC 305 result missing from my second semester results", "Registry", by=amina, days_ago=6,
               status="in_progress", replies=[
                   (amina, "My result for CSC 305 (2025/2026 second semester) shows as not available. I wrote the exam and the CA.", 0),
                   (self.office_staff["Registry"], "Thank you. We have asked the department for the score sheet and will update you.", 30),
               ])
        ticket("enquiry", "Can I pay the balance of my fees in March?", "Bursary", by=amina, days_ago=1,
               replies=[(amina, "My balance is 170,000 naira. Can I pay it after the examinations?", 0)])
        t = ticket("complaint", "No water in Block D hostel for three days", "Student Affairs",
                   by=self.students[5].user, days_ago=7, anon=True,
                   replies=[(None, "The taps in Block D have been dry since Monday. Students are buying water.", 0)])
        t.escalated = True
        t.save()
        ticket("complaint", "Projector in LT 1 not working", "Faculty Office", by=self.students[8].user, days_ago=2)
        ticket("callback", "Parent asking about a student's CA scores", "Registry", name="Mr. Adewale Ogunleye",
               phone="08051112233", days_ago=1, assigned=False,
               replies=[(None, "Raised by the AI receptionist. The caller asked about a particular student's CA scores, which "
                               "the receptionist cannot share. Please call back and confirm the caller's identity.", 0)])
        ticket("callback", "Visitor asking about weekend visiting hours", "Student Affairs", name="Mrs. Rose Etim",
               phone="08094445566", days_ago=0, assigned=False)
        ticket("admissions", "Applicant interested in Software Engineering, wants a campus visit", "Admissions",
               name="Khadija Aliyu", phone="07033334444", days_ago=1, replies=[
                   (None, "Admissions advisor summary: interests building apps, programming, teamwork. Credits: English, "
                          "Mathematics, Physics, Chemistry, Further Mathematics. Recommended B.Sc. Software Engineering, then "
                          "Computer Science. Meets requirements. Asked for a visit next week.", 0)])
        ticket("admissions", "Parent asking about Cyber Security for their son", "Admissions", name="Mr. Peter Nnaji",
               phone="08167778899", days_ago=4, status="in_progress", replies=[
                   (None, "Admissions advisor summary: interests security, networks. Credits: English, Mathematics, Economics, "
                          "Government, Literature. Recommended Cyber Security but Physics credit is missing.", 0),
                   (self.office_staff["Admissions"], "Called Mr. Nnaji. Explained the Physics requirement. He will check NECO results.", 26),
               ])
        ticket("enquiry", "Transcript request for a graduate", "Registry", name="Mrs. Joy Ibe", phone="08020001111",
               days_ago=10, status="resolved", replies=[(self.office_staff["Registry"], "Transcript sent by courier.", 50)])

    # ------------------------------------------------------------------
    def ai_documents(self):
        for code, notes in COURSE_NOTES.items():
            off = self.offerings[code]
            for title, text in notes:
                d = Document.objects.create(source_type=Document.SourceType.COURSE_MATERIAL, offering=off, title=title,
                                            approved_by=off.lecturer.user,
                                            uploaded_at=self.now - timedelta(days=self.rng.randint(5, 50)))
                index_document(d, text)
                d.file_path.name = ""  # text stored as chunks only in the demo
        for office, title, text in KNOWLEDGE_BASE:
            d = Document.objects.create(source_type=Document.SourceType.KNOWLEDGE_BASE, office=self.offices[office],
                                        title=title, approved_by=self.offices[office].head_user)
            index_document(d, text)

    # ------------------------------------------------------------------
    def online_classes(self):
        """Online classes lecturers posted with Zoom, Google Meet and Teams links, one of them on right now."""
        live_start = self.now.replace(second=0, microsecond=0) - timedelta(minutes=20)
        week_start = self.today - timedelta(days=self.today.weekday())
        extra = [
            ("SEN 403", live_start, 90, "https://zoom.us/j/84390127761", "Tutorial on test plans"),
            ("CSC 401", at(week_start + timedelta(days=12), 10), 120, "https://meet.google.com/rbx-qmwe-kfa", "Revision"),
            ("CYB 401", at(week_start + timedelta(days=9), 16), 60,
             "https://teams.microsoft.com/l/meetup-join/miu-cyb401-guest-lecture", "Guest lecture"),
            ("SEN 405", at(week_start + timedelta(days=8), 16), 60, "https://meet.google.com/hkd-zwpa-mte", "Usability clinic"),
        ]
        for code, starts, minutes, link, _what in extra:
            off = self.offerings[code]
            cs = ClassSession.objects.create(offering=off, starts_at=starts, ends_at=starts + timedelta(minutes=minutes),
                                             mode=ClassSession.Mode.ONLINE, venue="", meeting_link=link)
            when = timezone.localtime(cs.starts_at)
            label = "Zoom" if "zoom" in link else "Google Meet" if "meet.google" in link else "Microsoft Teams"
            Notification.objects.bulk_create([
                Notification(user=s.user, kind=Notification.Kind.CLASS_CHANGE, link="/classes/online/",
                             message=f"{code} has an online class on {when:%a %-d %b} at {when:%H:%M} on {label}. "
                                     "The Join button is on your timetable.",
                             created_at=self.now - timedelta(hours=26), is_read=True)
                for s in off.enrolled_students()
            ])

    # ------------------------------------------------------------------
    def admissions(self):
        """Applications, visit bookings and referrals that came in from the public pages."""
        from django.core.files.base import ContentFile

        from admissions import booking
        from admissions.models import Application, ApplicationDocument, Referral, VisitBooking

        amina, zainab = self.students[0].user, self.students[9].user
        refs = {}
        for key, (by, name, contact, friend, phone, email, rel, prog, status, days) in {
            "hauwa": (amina, amina.full_name, amina.email, "Hauwa Bello", "08031234501", "hauwa.bello@example.com",
                      "sibling", "B.Sc. Software Engineering", "applied", 12),
            "kabir": (amina, amina.full_name, amina.email, "Kabir Aliyu", "08031234502", "", "friend",
                      "B.Sc. Cyber Security", "contacted", 6),
            "tunde": (zainab, zainab.full_name, zainab.email, "Tunde Lawal", "08031234503", "tunde.lawal@example.com",
                      "relative", "B.Sc. Computer Science", "new", 2),
            "grace": (None, "Mrs. Comfort Etim", "08022223333", "Grace Etim", "08031234504", "", "child",
                      "B.Sc. Information Technology", "new", 1),
            "yusuf": (None, "Mr. Idris Bala", "idris.bala@example.com", "Yusuf Bala", "08031234505", "", "child",
                      "B.Sc. Software Engineering", "contacted", 9),
        }.items():
            refs[key] = Referral.objects.create(
                referrer_name=name, referrer_contact=contact, referrer_user=by, friend_name=friend, friend_phone=phone,
                friend_email=email, relationship=rel, programme=prog, status=status,
                created_at=self.now - timedelta(days=days, hours=3))

        apps = [
            # name, email, phone, dob, state, programme, mode, utme, olevel, status, days ago, referral, referred_by, docs
            ("Hauwa Bello", "hauwa.bello@example.com", "08031234501", "2007-05-02", "Kano", "B.Sc. Software Engineering",
             "utme", 268, {"English": "B2", "Mathematics": "A1", "Physics": "B3", "Chemistry": "C4", "Biology": "B3", "Economics": "C5"},
             "offer", 10, "hauwa", amina, "olevel jamb birth photo"),
            ("Chukwudi Nnaji", "chukwudi.nnaji@example.com", "08061110001", "2006-11-19", "Enugu", "B.Sc. Computer Science",
             "utme", 231, {"English": "C4", "Mathematics": "B3", "Physics": "C5", "Chemistry": "C6", "Further Mathematics": "B3"},
             "review", 4, None, None, "olevel jamb birth photo"),
            ("Aisha Umar", "aisha.umar@example.com", "08061110002", "2007-02-27", "Kaduna", "B.Sc. Cyber Security",
             "utme", 214, {"English": "B3", "Mathematics": "C5", "Physics": "C6", "Computer Studies": "B2", "Biology": "C4"},
             "documents", 3, None, zainab, "olevel jamb"),
            ("Peter Okoro", "peter.okoro@example.com", "08061110003", "2004-08-08", "Delta", "B.Sc. Information Technology",
             "direct", None, {"English": "C5", "Mathematics": "C6", "Physics": "C4", "Economics": "B3", "Geography": "C6"},
             "submitted", 1, None, None, "olevel birth photo"),
            ("Yusuf Bala", "yusuf.bala@example.com", "08031234505", "2007-09-14", "Bauchi", "B.Sc. Software Engineering",
             "utme", 189, {"English": "C6", "Mathematics": "D7", "Physics": "C5", "Chemistry": "C6", "Biology": "C5"},
             "declined", 8, "yusuf", None, "olevel jamb birth photo"),
            ("Esther Adamu", "esther.adamu@example.com", "08061110005", "2006-04-30", "Plateau", "B.Sc. Software Engineering",
             "utme", 252, {"English": "A1", "Mathematics": "B2", "Physics": "B3", "Chemistry": "B3", "Literature in English": "A1"},
             "submitted", 0, None, None, "olevel jamb birth photo"),
        ]
        messages = {
            "offer": "Congratulations. You have a provisional offer for B.Sc. Software Engineering. Bring the originals of "
                     "your documents to the Admissions Office for screening.",
            "documents": "Thank you. We still need your birth certificate and a passport photograph. Upload them on this page.",
            "declined": "Your Mathematics grade is below the credit the programme needs. You can apply again with a new O'level result.",
        }
        for (name, email, phone, dob, state, prog, mode, utme, olevel, status, days, ref, by, docs) in apps:
            a = Application.objects.create(
                full_name=name, email=email, phone=phone, date_of_birth=dob, state_of_origin=state, programme=prog,
                entry_mode=mode, jamb_reg_no=f"2026{hash_code(name) * 7919 % 10**8:08d}AB" if mode == "utme" else "",
                jamb_score=utme, olevel_results=olevel, guardian_name=f"{name.split()[-1]} family", guardian_phone="08035550101",
                referral=refs.get(ref), referred_by=by, status=status, applicant_message=messages.get(status, ""),
                created_at=self.now - timedelta(days=days, hours=5))
            for kind in docs.split():
                content, ext = (demo_photo(name), "png") if kind == "photo" else (demo_pdf(name, kind), "pdf")
                d = ApplicationDocument(application=a, kind=kind, original_name=f"{kind}-{name.split()[0].lower()}.{ext}",
                                        size_bytes=len(content), uploaded_at=a.created_at)
                d.file.save(d.original_name, ContentFile(content), save=True)

        # Visits: two already attended, the rest booked into real upcoming slots.
        for kind, day_back, hour, name, phone, size, prog, note in [
            ("tour", 5, 10, "Mr. Danladi Usman", "08077770001", 3, "B.Sc. Computer Science", "Coming with my son and his cousin."),
            ("advice", 2, 11, "Mrs. Ruth Okafor", "08077770002", 1, "B.Sc. Cyber Security", "Wants to know about direct entry."),
        ]:
            day = self.today - timedelta(days=day_back)
            while day.weekday() >= 5:
                day -= timedelta(days=1)
            VisitBooking.objects.create(kind=kind, starts_at=at(day, hour), name=name, phone=phone, party_size=size,
                                        programme=prog, note=note, status="attended",
                                        created_at=self.now - timedelta(days=day_back + 3))
        upcoming = [
            ("tour", 0, 0, "Hajiya Binta Sule", "08077770003", 2, "B.Sc. Software Engineering", "First time on campus."),
            ("tour", 0, 0, "Kelechi Ibe", "08077770004", 4, "B.Sc. Computer Science", "School group from a secondary school club."),
            ("advice", 0, 1, "Ibrahim Tanko", "08077770005", 1, "B.Sc. Information Technology", "UTME 224, asks about the cut-off."),
            ("advice", 1, 2, "Mary Edet", "08077770006", 1, "B.Sc. Software Engineering", ""),
            ("tour", 2, 1, "Olumide Fashola", "08077770007", 2, "B.Sc. Cyber Security", ""),
        ]
        for kind, day_i, slot_i, name, phone, size, prog, note in upcoming:
            day, row = booking.slots_for(kind)[day_i]
            VisitBooking.objects.create(kind=kind, starts_at=row[slot_i % len(row)].starts_at, name=name, phone=phone,
                                        party_size=size, programme=prog, note=note,
                                        created_at=self.now - timedelta(hours=self.rng.randint(2, 40)))

    # ------------------------------------------------------------------
    def fee_reminders(self):
        """The automatic fee reminders that would already have gone out this session."""
        from services import fee_reminders

        fee_reminders.backfill(self.today)
        for i, n in enumerate(Notification.objects.filter(kind=Notification.Kind.REMINDER, link__contains="?reminder=")):
            if i % 3:
                n.is_read = True
                n.save(update_fields=["is_read"])


def demo_pdf(name, kind):
    """A one-page placeholder PDF standing in for an applicant's scanned document."""
    title = {"olevel": "O'level result (demo placeholder)", "jamb": "UTME result slip (demo placeholder)",
             "birth": "Birth certificate (demo placeholder)"}.get(kind, "Document (demo placeholder)")
    text = f"BT /F1 18 Tf 60 760 Td ({title}) Tj 0 -30 Td /F1 12 Tf (Applicant: {name}) Tj 0 -18 Td " \
           f"(MIU Connect demo data. Not a real document.) Tj ET"
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(text)} >>\nstream\n{text}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode("latin-1")
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


def demo_photo(name):
    """A placeholder passport photo: the applicant's initials on a plain background."""
    from io import BytesIO

    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (300, 360), (222, 231, 240))
    draw = ImageDraw.Draw(img)
    initials = "".join(p[0] for p in name.split()[:2]).upper()
    try:
        font = ImageFont.load_default(size=96)
    except TypeError:
        font = ImageFont.load_default()
    box = draw.textbbox((0, 0), initials, font=font)
    draw.text(((300 - (box[2] - box[0])) / 2, (360 - (box[3] - box[1])) / 2 - 20), initials, fill=(61, 86, 117), font=font)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()

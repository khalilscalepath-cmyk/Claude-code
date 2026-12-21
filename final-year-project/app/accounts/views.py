# Demo accounts listed on the login page. They exist only in the demo
# database created by `python manage.py seed_demo`.
DEMO_PASSWORD = "miuconnect"

DEMO_ACCOUNTS = [
    {"role": "Student", "username": "MIU/23/CMP/SEN/101", "name": "Amina Bello, 400 level"},
    {"role": "Lecturer", "username": "MIU/STF/CMP/014", "name": "Dr. Ibrahim Musa"},
    {"role": "Office staff", "username": "bursary@miu.edu.ng", "name": "Mrs. Ngozi Okafor, Bursary"},
    {"role": "Office staff", "username": "admissions@miu.edu.ng", "name": "Mr. Tunde Bakare, Admissions"},
    {"role": "Administrator", "username": "faculty.admin@miu.edu.ng", "name": "Faculty administrator"},
]

# The four things the sign-in page says the platform does, beside the form.
LOGIN_FEATURES = [
    {"icon": "megaphone", "title": "Notices that reach everyone",
     "text": "Class changes go to every enrolled student, not one WhatsApp group."},
    {"icon": "clipboard-check", "title": "Coursework on one list",
     "text": "Reminders four days before, one day before and on the day."},
    {"icon": "scan-qr-code", "title": "Attendance by QR code",
     "text": "A new code every 15 seconds, with an early warning below 75%."},
    {"icon": "inbox", "title": "Offices that reply",
     "text": "Complaints and fee questions get a ticket and a reply date."},
]

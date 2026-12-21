# MIU Connect (demo app)

The working demo for the final year project *Design and Implementation of an
AI-Assisted Integrated Campus Communication and Student Services Platform for
MIU Faculty of Computing*, Mewar International University, Nigeria.

It is built from the design in chapter three: the 27 tables of Table 3.3
(the database uses the same table names), the classes of Figure 3.2 and the
four modules of Figure 3.8. It runs on sample data only and stands apart from
the University's student portal; people come in through one CSV import.

## Run it

You need Python 3.11 or newer.

```bash
cd final-year-project/app
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Open http://127.0.0.1:8000. The login page lists the demo accounts; click one
to fill the form. Every account uses the password `miuconnect`.

| Role | Sign in with | Who |
| --- | --- | --- |
| Student | `MIU/23/CMP/SEN/101` | Amina Bello, 400 level Software Engineering |
| Lecturer | `MIU/STF/CMP/014` | Dr. Ibrahim Musa (SEN 401, SEN 405) |
| Lecturer | `MIU/STF/CMP/021` | Dr. Funmilayo Adeyemi (SEN 403) |
| Office staff | `bursary@miu.edu.ng` | Mrs. Ngozi Okafor, Bursary |
| Office staff | `admissions@miu.edu.ng` | Mr. Tunde Bakare, Admissions |
| Administrator | `faculty.admin@miu.edu.ng` | Faculty administrator |

Parents, visitors and applicants use the public page at http://127.0.0.1:8000/visit/
with no login.

`seed_demo` wipes and refills the demo tables. Dates are worked out from the
day you run it, so countdowns and overdue tickets always look current.

## Background jobs

Reminders (4 days, 1 day and on the due day) and ticket escalation run from one
command. In the pilot Celery runs it every hour; for the demo run it by hand or
from cron or Windows Task Scheduler:

```bash
python manage.py run_jobs
```

## AI features

Set `ANTHROPIC_API_KEY` to have Claude write the answers of the study
assistant, the receptionist and the admissions advisor. Without a key they
still work in an offline demo mode that builds answers from the retrieved
passages with fixed wording, and every answer says which mode produced it.
Either way, only the question and the retrieved passages are sent out; fee
records and personal details never are.

## Tests

```bash
python manage.py test tests
```

17 tests, named after the functional requirements FR1 to FR15 in Table 3.4.

## How the demo differs from the pilot design

Chapter three (section 3.2.5) plans PostgreSQL with pgvector, Redis, Celery
and Django Channels for the pilot. The demo keeps the same modules, tables
and roles but runs on one laptop:

| Pilot design | Demo |
| --- | --- |
| PostgreSQL with pgvector | SQLite (set `DATABASE_URL` for PostgreSQL) |
| Sentence-transformer embeddings | Keyword vectors with cosine similarity, same formula |
| Celery and Redis | `python manage.py run_jobs` |
| WebSockets (Channels) | HTMX polling every 5 seconds in messages |
| Web Push and e-mail | In-app notifications; e-mail to the console when `SEND_NOTIFICATION_EMAILS=1` |

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite file | PostgreSQL connection for a real deployment |
| `ANTHROPIC_API_KEY` | empty | Turns on Claude for the AI features |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Model used when the key is set |
| `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS` | development values | Must be set for any deployment |

Early warning thresholds, reminder days and the QR code window are in
`miuconnect/settings.py` (`EARLY_WARNING`, `REMINDER_DAYS`, `QR_WINDOW_SECONDS`).

## Code map

| Folder | Chapter three part | What it holds |
| --- | --- | --- |
| `accounts/` | Accounts and roles | `users`, `departments`, `students`, `lecturers`, `offices`, `office_staff`; login by matric number, staff number or e-mail |
| `academics/` | Academic tracking | Courses, offerings, timetable, assignments, CA scores, QR attendance, early warning, library |
| `comms/` | Communication | Announcements, notifications (NotificationService), channels and direct messages, meetings |
| `services/` | Student services | Fee items, payments and statements, complaint tickets, CRM inbox, admissions leads |
| `ai/` | AI assistance | Documents and passages, RetrievalService, StudyAssistant, Receptionist, AdmissionsAdvisor, public page |
| `core/` | Shell | Role overviews, navigation, people import, `seed_demo`, `run_jobs`, design system page (`/design/`) |
| `static/src/app.css` | | Design tokens and components (Tailwind CSS v4) |
| `tests/` | Chapter four | Requirement tests |

The built stylesheet, fonts and HTMX are committed, so Node is only needed
to change the styles (`npm install`, then `npm run build`).

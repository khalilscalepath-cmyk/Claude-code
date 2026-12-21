# MIU Connect (demo app)

The working demo for the final year project *Design and Implementation of an
AI-Assisted Integrated Campus Communication and Student Services Platform*,
Faculty of Computing, Mewar International University, Nigeria.

It runs on sample data only. It is standalone from the University's student
portal; data comes in through one import step.

## Run it

You need Python 3.11 or newer.

```bash
cd final-year-project/app
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_users
python manage.py runserver
```

Open http://127.0.0.1:8000 and sign in with one of the demo accounts listed on
the login page. They all use the password `miuconnect`.

The built stylesheet, fonts and HTMX are committed, so Node is only needed
to change the styles:

```bash
npm install
npm run build      # or: npm run watch
```

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite file | PostgreSQL connection for a real deployment |
| `ANTHROPIC_API_KEY` | empty | Turns on Claude for the AI features; without it they run in a labelled offline demo mode |
| `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS` | development values | Must be set for any deployment |

## Layout

| Folder | What it holds |
| --- | --- |
| `accounts/` | The user model (matric or staff number login) and the four roles |
| `core/` | Shell, navigation, role overviews and the design system page (`/design/`) |
| `static/src/app.css` | Design tokens and components (Tailwind CSS v4) |
| `templates/` | Page templates |

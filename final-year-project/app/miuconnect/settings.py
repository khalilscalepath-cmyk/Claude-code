"""
Settings for MIU Connect.

The demo runs on SQLite with no outside services. Production settings come
from environment variables: SECRET_KEY, DEBUG, ALLOWED_HOSTS, DATABASE_URL
(PostgreSQL) and ANTHROPIC_API_KEY for the AI features.
"""

import os
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name, default=False):
    return os.environ.get(name, str(default)).lower() in {"1", "true", "yes", "on"}


SECRET_KEY = os.environ.get(
    "SECRET_KEY", "dev-only-key-change-me-before-any-real-deployment"
)
# Vercel sets VERCEL=1 in its builds and functions. The hosted demo runs
# with DEBUG off on *.vercel.app, and keeps its SQLite file in /tmp, the only
# folder a Vercel function can write to (see miuconnect/wsgi.py).
ON_VERCEL = bool(os.environ.get("VERCEL"))

DEBUG = env_bool("DEBUG", not ON_VERCEL)
ALLOWED_HOSTS = os.environ.get(
    "ALLOWED_HOSTS", ".vercel.app,localhost,127.0.0.1" if ON_VERCEL else "localhost,127.0.0.1"
).split(",")
CSRF_TRUSTED_ORIGINS = ["https://*.vercel.app"] if ON_VERCEL else []
if ON_VERCEL:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
    # Each Vercel instance seeds the same demo data, so a signed-cookie session
    # keeps people signed in when a request lands on a different instance.
    SESSION_ENGINE = "django.contrib.sessions.backends.signed_cookies"

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.humanize",
    "accounts",
    "academics",
    "comms",
    "services",
    "ai",
    "core",
    "admissions",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "miuconnect.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
                "core.context_processors.navigation",
            ],
        },
    },
]

WSGI_APPLICATION = "miuconnect.wsgi.application"


def database_from_url(url):
    parts = urlparse(url)
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": parts.path.lstrip("/"),
        "USER": parts.username or "",
        "PASSWORD": parts.password or "",
        "HOST": parts.hostname or "",
        "PORT": str(parts.port or ""),
    }


if os.environ.get("DATABASE_URL"):
    DATABASES = {"default": database_from_url(os.environ["DATABASE_URL"])}
elif ON_VERCEL:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": "/tmp/miuconnect.sqlite3"}}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

AUTH_USER_MODEL = "accounts.User"
LOGIN_URL = "accounts:login"
LOGIN_REDIRECT_URL = "core:home"
LOGOUT_REDIRECT_URL = "accounts:login"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-gb"
TIME_ZONE = os.environ.get("MIU_TIME_ZONE", "Africa/Lagos")
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"
try:
    STATIC_ROOT.mkdir(exist_ok=True)  # WhiteNoise expects it; `collectstatic` fills it for deployment
except OSError:
    pass  # read-only filesystem, as on Vercel
# On Vercel, WhiteNoise serves the files straight from static/ without collectstatic.
WHITENOISE_USE_FINDERS = ON_VERCEL

MEDIA_URL = "media/"
MEDIA_ROOT = Path("/tmp/media") if ON_VERCEL else BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Academic session shown across the app.
MIU_SESSION = os.environ.get("MIU_SESSION", "2026/2027")
MIU_SEMESTER = os.environ.get("MIU_SEMESTER", "First semester")

# AI features. With no key the app runs in a labelled offline demo mode.
ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
ANTHROPIC_MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-opus-5-5")

AUTHENTICATION_BACKENDS = ["accounts.backends.MIULoginBackend"]

# Early warning thresholds (FR9). Administrators can change them here.
EARLY_WARNING = {
    "attendance_min_percent": 75,
    "missed_assignments": 2,
    "ca_pass_percent": 40,
}
# Reminder points for assignments (FR7), in days before the due date.
REMINDER_DAYS = [4, 1, 0]
# School-fee deadline for this session. Automatic fee reminders count down to it.
FEE_DEADLINE = os.environ.get("FEE_DEADLINE", "2027-01-15")
# How long each QR code stays valid (FR8).
QR_WINDOW_SECONDS = 15

# E-mail notifications print to the console in the demo. Set EMAIL_BACKEND
# and the SMTP settings for a real deployment.
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
DEFAULT_FROM_EMAIL = "MIU Connect <no-reply@miu.edu.ng>"
SEND_NOTIFICATION_EMAILS = env_bool("SEND_NOTIFICATION_EMAILS", False)

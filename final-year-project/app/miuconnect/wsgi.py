"""
WSGI entry point for MIU Connect.

On Vercel the filesystem is read-only apart from /tmp, and /tmp starts empty
on every new instance. So the first request an instance serves builds the
tables and seeds the demo data there. Changes made in the hosted demo last
only as long as that instance does.
"""

import os
from pathlib import Path

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "miuconnect.settings")

application = get_wsgi_application()
app = application  # the name Vercel's Python runtime also looks for

if os.environ.get("VERCEL") and not os.environ.get("DATABASE_URL"):
    marker = Path("/tmp/miuconnect.seeded")
    if not marker.exists():
        from django.core.management import call_command

        call_command("migrate", interactive=False, verbosity=0)
        call_command("seed_demo", verbosity=0)
        marker.touch()

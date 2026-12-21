"""NotificationService (class diagram, Figure 3.2).

One call saves an in-app notification for every recipient. In the pilot the
same call also queues Web Push and e-mail through Celery; in the demo, e-mail
goes to the console when SEND_NOTIFICATION_EMAILS is on and push is left out.
"""

from django.conf import settings
from django.core.mail import send_mass_mail

from .models import Notification


class NotificationService:
    @staticmethod
    def notify(users, kind, message, link=""):
        users = [u for u in users if u is not None]
        Notification.objects.bulk_create(
            [Notification(user=u, kind=kind, message=message[:255], link=link) for u in users]
        )
        if settings.SEND_NOTIFICATION_EMAILS:
            NotificationService.send_email(users, message, link)
        return len(users)

    @staticmethod
    def send_email(users, message, link=""):
        body = f"{message}\n\nOpen MIU Connect: {link}" if link else message
        mails = [("MIU Connect", body, settings.DEFAULT_FROM_EMAIL, [u.email]) for u in users if u.email]
        send_mass_mail(mails, fail_silently=True)

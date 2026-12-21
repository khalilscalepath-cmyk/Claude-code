from django.urls import path

from . import views

app_name = "comms"

urlpatterns = [
    path("announcements/", views.announcements, name="announcements"),
    path("notifications/", views.notifications, name="notifications"),
    path("notifications/<int:pk>/", views.open_notification, name="open_notification"),
    path("messages/", views.inbox, name="inbox"),
    path("messages/people/", views.people, name="people"),
    path("messages/<int:pk>/", views.conversation, name="conversation"),
    path("messages/with/<int:user_id>/", views.new_direct, name="new_direct"),
    path("meetings/", views.meetings, name="meetings"),
    path("meetings/<int:pk>/answer/", views.meeting_answer, name="meeting_answer"),
]

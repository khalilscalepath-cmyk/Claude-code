from django.urls import path

from . import views

app_name = "services"

urlpatterns = [
    path("fees/", views.fees, name="fees"),
    path("fees/statement.csv", views.fees_download, name="fees_download"),
    path("fees/records/", views.fee_records, name="fee_records"),
    path("fees/reminders/", views.fee_reminder_page, name="fee_reminders"),
    path("fees/records/import/", views.fee_import, name="fee_import"),
    path("fees/records/<int:pk>/", views.fee_student, name="fee_student"),
    path("complaints/", views.my_tickets, name="my_tickets"),
    path("complaints/<int:pk>/", views.my_ticket, name="my_ticket"),
    path("crm/", views.crm, name="crm"),
    path("crm/leads/", views.leads, name="leads"),
    path("crm/<int:pk>/", views.ticket, name="ticket"),
]

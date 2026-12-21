from django.urls import path

from . import views

app_name = "admissions"

urlpatterns = [
    path("apply/", views.apply, name="apply"),
    path("apply/done/<str:reference>/", views.applied, name="applied"),
    path("apply/status/", views.status, name="status"),
    path("apply/status/upload/", views.status_upload, name="status_upload"),
    path("book-a-visit/", views.visit, name="visit"),
    path("book-a-visit/done/<str:reference>/", views.visit_booked, name="visit_booked"),
    path("refer/", views.refer, name="refer"),
    path("admissions/", views.home, name="home"),
    path("admissions/applications/<int:pk>/", views.application, name="application"),
    path("admissions/documents/<int:pk>/", views.document, name="document"),
    path("admissions/visits/<int:pk>/", views.visit_status, name="visit_status"),
    path("admissions/referrals/<int:pk>/", views.referral_status, name="referral_status"),
]

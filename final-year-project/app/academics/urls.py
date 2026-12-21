from django.urls import path

from . import views

app_name = "academics"

urlpatterns = [
    path("courses/", views.courses, name="courses"),
    path("courses/<int:pk>/", views.course_detail, name="course"),
    path("timetable/", views.timetable, name="timetable"),
    path("classes/<int:pk>/change/", views.class_change, name="class_change"),
    path("classes/online/", views.online_classes, name="online"),
    path("teaching-load/", views.teaching_load, name="teaching_load"),
    path("courses/assign/", views.course_assignment, name="assign"),
    path("upcoming/", views.upcoming, name="upcoming"),
    path("assignments/", views.assignments, name="assignments"),
    path("assignments/new/", views.assignment_new, name="assignment_new"),
    path("assignments/<int:pk>/", views.assignment_detail, name="assignment"),
    path("attendance/", views.attendance_mine, name="attendance_mine"),
    path("attendance/classes/", views.attendance_sessions, name="attendance_sessions"),
    path("attendance/classes/<int:pk>/", views.attendance_live, name="attendance_live"),
    path("attendance/classes/<int:pk>/code/", views.attendance_qr, name="attendance_qr"),
    path("attendance/scan/<int:pk>/<str:token>/", views.scan, name="scan"),
    path("early-warning/", views.early_warning, name="early_warning"),
    path("library/", views.library, name="library"),
]

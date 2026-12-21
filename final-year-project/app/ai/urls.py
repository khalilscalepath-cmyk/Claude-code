from django.urls import path

from . import views

app_name = "ai"

urlpatterns = [
    path("study/", views.study, name="study"),
    path("study/<int:pk>/", views.study, name="study_course"),
    path("study/<int:pk>/ask/", views.study_ask, name="study_ask"),
    path("study/<int:pk>/clear/", views.study_clear, name="study_clear"),
    path("study/<int:pk>/quiz/", views.quiz, name="quiz"),
    path("courses/<int:pk>/materials/new/", views.material_new, name="material_new"),
    path("knowledge/", views.knowledge, name="knowledge"),
    path("visit/", views.visit, name="visit"),
    path("visit/ask/", views.visit_ask, name="visit_ask"),
    path("visit/callback/", views.visit_callback, name="visit_callback"),
    path("visit/advisor/", views.advisor, name="advisor"),
    path("visit/advisor/book/", views.advisor_book, name="advisor_book"),
]

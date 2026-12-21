from django.urls import path

from . import views

app_name = "core"

urlpatterns = [
    path("", views.home, name="home"),
    path("people/", views.people, name="people"),
    path("design/", views.design, name="design"),
]

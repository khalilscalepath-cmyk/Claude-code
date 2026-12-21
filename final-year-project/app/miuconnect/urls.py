from django.contrib import admin
from django.urls import include, path

admin.site.site_header = "MIU Connect administration"
admin.site.site_title = "MIU Connect"
admin.site.index_title = "People and data"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/", include("accounts.urls")),
    path("", include("core.urls")),
]

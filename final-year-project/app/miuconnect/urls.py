from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

admin.site.site_header = "MIU Connect administration"
admin.site.site_title = "MIU Connect"
admin.site.index_title = "People and data"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/", include("accounts.urls")),
    path("", include("academics.urls")),
    path("", include("comms.urls")),
    path("", include("services.urls")),
    path("", include("ai.urls")),
    path("", include("core.urls")),
    path("", include("admissions.urls")),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

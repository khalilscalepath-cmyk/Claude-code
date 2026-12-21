from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class MIUUserAdmin(UserAdmin):
    list_display = ("username", "first_name", "last_name", "role", "is_active")
    list_filter = ("role", "is_active")
    fieldsets = UserAdmin.fieldsets + (("MIU Connect", {"fields": ("role", "title", "phone")}),)
    add_fieldsets = UserAdmin.add_fieldsets + (("MIU Connect", {"fields": ("role", "title")}),)

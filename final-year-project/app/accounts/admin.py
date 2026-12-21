from django.contrib import admin

from .models import Department, Lecturer, Office, OfficeStaff, Student, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("full_name", "email", "role", "is_active", "created_at")
    list_filter = ("role", "is_active")
    search_fields = ("full_name", "email")
    exclude = ("password",)


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ("matric_no", "user", "department", "level")
    list_filter = ("department", "level")
    search_fields = ("matric_no", "user__full_name")


@admin.register(Lecturer)
class LecturerAdmin(admin.ModelAdmin):
    list_display = ("staff_no", "user", "department", "office_location")
    search_fields = ("staff_no", "user__full_name")


admin.site.register(Department)
admin.site.register(Office)
admin.site.register(OfficeStaff)

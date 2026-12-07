from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class HeritageUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("Heritage AI", {"fields": ("role", "institution", "preferred_language")}),)
    list_display = ("username", "email", "role", "is_active")
    list_filter = ("role", "is_active")

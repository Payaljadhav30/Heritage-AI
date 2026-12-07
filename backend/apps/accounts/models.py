from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Single user table; behaviour is decided by `role` (master prompt A4).

    Visitors are anonymous (no row). Superusers are always treated as admins.
    """

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        TEACHER = "teacher", "Teacher"
        RESEARCHER = "researcher", "Researcher"
        CONTRIBUTOR = "contributor", "Contributor"
        ADMIN = "admin", "Admin"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    institution = models.CharField(max_length=200, blank=True)
    preferred_language = models.CharField(max_length=5, default="en")

    @property
    def is_admin_role(self):
        return self.is_superuser or self.role == self.Role.ADMIN

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

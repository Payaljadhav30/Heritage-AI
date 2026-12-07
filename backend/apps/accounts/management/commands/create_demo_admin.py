import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create or update the demo admin from DEMO_ADMIN_USERNAME / DEMO_ADMIN_EMAIL / DEMO_ADMIN_PASSWORD in .env."

    def handle(self, *args, **opts):
        username = os.environ.get("DEMO_ADMIN_USERNAME", "").strip()
        email = os.environ.get("DEMO_ADMIN_EMAIL", "").strip()
        password = os.environ.get("DEMO_ADMIN_PASSWORD", "")
        if not username or not password:
            raise CommandError("Set DEMO_ADMIN_USERNAME and DEMO_ADMIN_PASSWORD in .env first. No default credentials exist.")
        User = get_user_model()
        user, created = User.objects.get_or_create(username=username, defaults={"email": email})
        user.email = email or user.email
        user.role = User.Role.ADMIN
        user.is_staff = True
        user.is_superuser = True
        user.set_password(password)
        user.save()
        self.stdout.write(self.style.SUCCESS(f"{'Created' if created else 'Updated'} demo admin '{username}'."))

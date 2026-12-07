import uuid

from django.conf import settings
from django.db import models

from apps.monuments.models import Monument


def contribution_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"contributions/{uuid.uuid4().hex}.{ext}"


class Contribution(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    contributor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="contributions")
    monument = models.ForeignKey(Monument, null=True, blank=True, on_delete=models.SET_NULL, related_name="contributions")
    suggested_monument = models.ForeignKey(Monument, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
                                           help_text="From EXIF GPS — a suggestion only, never auto-approved.")
    photo = models.FileField(upload_to=contribution_path)
    contributor_name = models.CharField(max_length=200)
    location_text = models.CharField(max_length=300, blank=True)
    description = models.TextField(blank=True)
    licence = models.CharField(max_length=40, default="CC BY-SA 4.0")
    consent_given = models.BooleanField()
    gps_lat = models.FloatField(null=True, blank=True)
    gps_lon = models.FloatField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ModerationEvent(models.Model):
    contribution = models.ForeignKey(Contribution, related_name="history", on_delete=models.CASCADE)
    moderator = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    from_status = models.CharField(max_length=20)
    to_status = models.CharField(max_length=20)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

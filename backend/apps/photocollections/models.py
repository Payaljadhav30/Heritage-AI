import uuid

from django.conf import settings
from django.db import models

from apps.monuments.models import Monument


def original_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"originals/c{instance.collection_id}/{uuid.uuid4().hex}.{ext}"


def processing_path(instance, filename):
    return f"processing/c{instance.collection_id}/{uuid.uuid4().hex}.jpg"


class PhotoCollection(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PHOTOS_UPLOADED = "photos_uploaded", "Photos Uploaded"
        UNDER_REVIEW = "under_review", "Under Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    monument = models.ForeignKey(Monument, related_name="collections", on_delete=models.CASCADE)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    review_reason = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="collections")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.monument.name} — {self.title}"

    @property
    def is_locked(self):
        """Photos cannot be added or deleted after approval."""
        return self.status == self.Status.APPROVED


class Photo(models.Model):
    collection = models.ForeignKey(PhotoCollection, related_name="photos", on_delete=models.CASCADE)
    original = models.FileField(upload_to=original_path, help_text="Never modified after upload.")
    processing_copy = models.FileField(upload_to=processing_path, blank=True)
    original_filename = models.CharField(max_length=255)
    sha256 = models.CharField(max_length=64, db_index=True)
    size_bytes = models.PositiveBigIntegerField()
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    excluded = models.BooleanField(default=False, help_text="Excluded manually by an admin from reconstruction.")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

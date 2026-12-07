from django.conf import settings
from django.db import models

from apps.photocollections.models import PhotoCollection


class ReconstructionRun(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    class Profile(models.TextChoices):
        PREVIEW = "preview", "Preview"
        STANDARD = "standard", "Standard"
        HIGH = "high", "High"

    class ResultKind(models.TextChoices):
        NONE = "none", "No result"
        SPARSE = "sparse", "Sparse point cloud only"
        POINT_CLOUD = "point_cloud", "Point cloud only — mesh generation failed"
        MESH = "mesh", "Textured / untextured mesh"

    collection = models.ForeignKey(PhotoCollection, related_name="runs", on_delete=models.CASCADE)
    backend = models.CharField(max_length=40, default="colmap_openmvs")
    profile = models.CharField(max_length=20, choices=Profile.choices, default=Profile.STANDARD)
    parameters = models.JSONField(default=dict)
    high_override = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    result_kind = models.CharField(max_length=20, choices=ResultKind.choices, default=ResultKind.NONE)
    failure_reason = models.TextField(blank=True)
    last_completed_stage = models.CharField(max_length=60, blank=True)
    workspace = models.CharField(max_length=500, blank=True)
    image_count = models.PositiveIntegerField(default=0)
    registered_images = models.PositiveIntegerField(null=True, blank=True)
    peak_memory_mb = models.FloatField(null=True, blank=True)
    job = models.ForeignKey("jobs.Job", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    tool_versions = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class RunStage(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        RUNNING = "running", "Running"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        SKIPPED = "skipped", "Skipped"
        CANCELLED = "cancelled", "Cancelled"

    run = models.ForeignKey(ReconstructionRun, related_name="stages", on_delete=models.CASCADE)
    order = models.PositiveIntegerField()
    name = models.CharField(max_length=60)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    command = models.TextField(blank=True)
    exit_code = models.IntegerField(null=True, blank=True)
    log = models.TextField(blank=True)
    message = models.TextField(blank=True)
    seconds = models.FloatField(null=True, blank=True)
    peak_memory_mb = models.FloatField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["order"]
        constraints = [models.UniqueConstraint(fields=["run", "name"], name="uniq_stage_per_run")]


class CameraPose(models.Model):
    """Camera centre and viewing direction from the COLMAP sparse model (world frame)."""

    run = models.ForeignKey(ReconstructionRun, related_name="poses", on_delete=models.CASCADE)
    image_name = models.CharField(max_length=255)
    cx = models.FloatField()
    cy = models.FloatField()
    cz = models.FloatField()
    dx = models.FloatField()
    dy = models.FloatField()
    dz = models.FloatField()

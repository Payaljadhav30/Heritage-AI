import uuid

from django.conf import settings
from django.db import models

from apps.monuments.models import Monument


def model_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"models/m{instance.monument_id}/{uuid.uuid4().hex}.{ext}"


class ModelVersion(models.Model):
    class Origin(models.TextChoices):
        LOCAL = "local", "Reconstructed locally"
        EXTERNAL = "external", "Reconstructed externally"
        DEMO_SAMPLE = "demo_sample", "Demo sample model"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        ARCHIVED = "archived", "Archived"

    class Kind(models.TextChoices):
        MESH = "mesh", "Mesh"
        POINT_CLOUD = "point_cloud", "Point cloud"

    monument = models.ForeignKey(Monument, related_name="model_versions", on_delete=models.CASCADE)
    label = models.CharField(max_length=200)
    origin = models.CharField(max_length=20, choices=Origin.choices)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.MESH)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    source_file = models.FileField(upload_to=model_path, blank=True, help_text="As produced / uploaded.")
    display_file = models.FileField(upload_to=model_path, blank=True, help_text="GLB / PLY served to the viewer.")
    file_format = models.CharField(max_length=10, blank=True)
    file_size_bytes = models.PositiveBigIntegerField(default=0)
    run = models.OneToOneField("reconstruction.ReconstructionRun", null=True, blank=True, on_delete=models.SET_NULL, related_name="model_version")
    source_collection = models.ForeignKey("photocollections.PhotoCollection", null=True, blank=True, on_delete=models.SET_NULL)
    # Provenance (mandatory for external models)
    tool = models.CharField(max_length=120, blank=True)
    tool_version = models.CharField(max_length=60, blank=True)
    platform = models.CharField(max_length=120, blank=True)
    produced_on = models.DateField(null=True, blank=True)
    attribution = models.TextField(blank=True, help_text="Creator / licence for demo sample or imported models.")
    notes = models.TextField(blank=True)
    conversion_log = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def provenance_text(self):
        if self.origin == self.Origin.DEMO_SAMPLE:
            return "Demo sample model — not reconstructed from uploaded photos."
        if self.origin == self.Origin.EXTERNAL:
            tool = f"{self.tool} {self.tool_version}".strip() or "an external tool"
            return f"Reconstructed externally with {tool}."
        return "Reconstructed locally by Heritage AI from an approved photo collection."

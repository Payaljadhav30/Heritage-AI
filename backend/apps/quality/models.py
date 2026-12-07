from django.db import models

from apps.models3d.models import ModelVersion


class QualityReport(models.Model):
    """Descriptive mesh statistics (Trimesh). No accuracy claims."""

    model_version = models.OneToOneField(ModelVersion, related_name="quality_report", on_delete=models.CASCADE)
    metrics = models.JSONField(default=dict)
    findings = models.JSONField(default=list, help_text="Plain-language observations.")
    limitations = models.TextField()
    generated_at = models.DateTimeField(auto_now=True)


class CoverageReport(models.Model):
    model_version = models.OneToOneField(ModelVersion, related_name="coverage_report", on_delete=models.CASCADE)
    camera_count = models.PositiveIntegerField(default=0)
    sectors = models.JSONField(default=list, help_text="Cameras per azimuth sector around the model centre.")
    elevation = models.JSONField(default=dict)
    suggestions = models.JSONField(default=list)
    cameras = models.JSONField(default=list, help_text="Camera centres/directions for visualisation.")
    limitations = models.TextField()
    generated_at = models.DateTimeField(auto_now=True)


class ChangeComparison(models.Model):
    """Relative difference between two model versions (not an absolute measurement)."""

    a = models.ForeignKey(ModelVersion, related_name="+", on_delete=models.CASCADE)
    b = models.ForeignKey(ModelVersion, related_name="+", on_delete=models.CASCADE)
    metrics = models.JSONField(default=dict)
    limitations = models.TextField()
    generated_at = models.DateTimeField(auto_now=True)

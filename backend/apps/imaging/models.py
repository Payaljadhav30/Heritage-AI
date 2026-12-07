from django.db import models

from apps.photocollections.models import Photo, PhotoCollection


class PhotoAnalysis(models.Model):
    """Measurements are stored as numbers; the label is derived from configurable thresholds."""

    class Label(models.TextChoices):
        GOOD = "good", "Good"
        ACCEPTABLE = "acceptable", "Acceptable"
        POOR = "poor", "Poor"
        POSSIBLE_DUPLICATE = "possible_duplicate", "Possible duplicate"
        NEEDS_REVIEW = "needs_review", "Needs review"

    photo = models.OneToOneField(Photo, related_name="analysis", on_delete=models.CASCADE)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    megapixels = models.FloatField()
    blur_variance = models.FloatField(help_text="Variance of the Laplacian (higher = sharper).")
    brightness = models.FloatField(help_text="Mean grey level 0-255.")
    contrast = models.FloatField(help_text="Std-dev of grey level.")
    overexposed_pct = models.FloatField()
    underexposed_pct = models.FloatField()
    histogram = models.JSONField(default=list, help_text="32-bin grey histogram (fractions).")
    phash = models.CharField(max_length=32)
    exif = models.JSONField(default=dict, blank=True)
    has_exif = models.BooleanField(default=False)
    gps_lat = models.FloatField(null=True, blank=True)
    gps_lon = models.FloatField(null=True, blank=True)
    camera = models.CharField(max_length=200, blank=True)
    focal_length_mm = models.FloatField(null=True, blank=True)
    label = models.CharField(max_length=30, choices=Label.choices)
    reasons = models.JSONField(default=list)
    duplicate_of = models.ForeignKey(Photo, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    thresholds_used = models.JSONField(default=dict)
    analysed_at = models.DateTimeField(auto_now=True)


class CollectionReport(models.Model):
    collection = models.OneToOneField(PhotoCollection, related_name="report", on_delete=models.CASCADE)
    totals = models.JSONField(default=dict)
    sufficiency = models.CharField(max_length=40)
    sufficiency_reason = models.TextField()
    recommendations = models.JSONField(default=list)
    thresholds_used = models.JSONField(default=dict)
    feature_groups = models.JSONField(default=list, blank=True, help_text="Computed ORB match groups.")
    generated_at = models.DateTimeField(auto_now=True)


class ManualGroup(models.Model):
    """A photo group defined by hand by an admin (labelled 'manual', vs computed groups)."""

    collection = models.ForeignKey(PhotoCollection, related_name="manual_groups", on_delete=models.CASCADE)
    name = models.CharField(max_length=120)
    photos = models.ManyToManyField(Photo, related_name="manual_groups")

from django.db import models

from apps.models3d.models import ModelVersion


class Hotspot(models.Model):
    class Category(models.TextChoices):
        PILLAR = "pillar", "Pillar"
        DOORWAY = "doorway", "Doorway / gateway"
        SCULPTURE = "sculpture", "Sculpture"
        CARVING = "carving", "Carving / relief"
        ROOF = "roof", "Roof / dome / shikhara"
        WALL = "wall", "Wall / bastion"
        INSCRIPTION = "inscription", "Inscription"
        PAINTING = "painting", "Painting / mural"
        OTHER = "other", "Other"

    model_version = models.ForeignKey(ModelVersion, related_name="hotspots", on_delete=models.CASCADE)
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    style = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    purpose = models.TextField(blank=True)
    historical_importance = models.TextField(blank=True)
    cultural_importance = models.TextField(blank=True)
    relation_to_monument = models.TextField(blank=True)
    position = models.JSONField(help_text="[x, y, z] in model coordinates.")
    normal = models.JSONField(default=list, blank=True)
    camera_position = models.JSONField(default=list, blank=True)
    sources = models.ManyToManyField("heritage.Source", blank=True, related_name="hotspots")
    image_url = models.URLField(max_length=600, blank=True)
    image_credit = models.CharField(max_length=300, blank=True)
    is_verified = models.BooleanField(default=False)
    is_published = models.BooleanField(default=True)
    is_demo_data = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]


class Tour(models.Model):
    model_version = models.ForeignKey(ModelVersion, related_name="tours", on_delete=models.CASCADE)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    is_published = models.BooleanField(default=False)


class TourStop(models.Model):
    tour = models.ForeignKey(Tour, related_name="stops", on_delete=models.CASCADE)
    hotspot = models.ForeignKey(Hotspot, on_delete=models.CASCADE)
    order = models.PositiveIntegerField()
    narration = models.TextField(blank=True)

    class Meta:
        ordering = ["order"]


class ScaleCalibration(models.Model):
    """Admin-provided reference: two points and their real distance. Measurements are approximate."""

    model_version = models.OneToOneField(ModelVersion, related_name="scale", on_delete=models.CASCADE)
    point_a = models.JSONField()
    point_b = models.JSONField()
    real_distance_m = models.FloatField()
    note = models.TextField(blank=True)

    @property
    def metres_per_unit(self):
        import math

        d = math.dist(self.point_a, self.point_b)
        return self.real_distance_m / d if d > 0 else None

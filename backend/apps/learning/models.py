from django.conf import settings
from django.db import models

from apps.monuments.models import Monument


class Favourite(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favourites")
    monument = models.ForeignKey(Monument, on_delete=models.CASCADE, related_name="favourited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "monument"], name="uniq_favourite")]


class SectionProgress(models.Model):
    """A learner marked a published content section as read."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="section_progress")
    section = models.ForeignKey("heritage.ContentSection", on_delete=models.CASCADE)
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "section"], name="uniq_section_progress")]


class Achievement(models.Model):
    """Only awarded from real recorded activity (see learning.services.ACHIEVEMENT_RULES)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="achievements")
    code = models.CharField(max_length=40)
    title = models.CharField(max_length=120)
    earned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "code"], name="uniq_achievement")]

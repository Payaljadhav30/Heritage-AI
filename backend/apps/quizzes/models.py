from django.conf import settings
from django.db import models

from apps.monuments.models import Monument


class Question(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft (awaiting admin approval)"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    class Origin(models.TextChoices):
        MANUAL = "manual", "Written by administrator"
        AI_DRAFT = "ai_draft", "AI draft from a verified section"

    monument = models.ForeignKey(Monument, on_delete=models.CASCADE, related_name="questions")
    source_section = models.ForeignKey("heritage.ContentSection", on_delete=models.PROTECT, related_name="questions")
    text = models.TextField()
    choices = models.JSONField(help_text="List of answer strings.")
    correct_index = models.PositiveSmallIntegerField()
    explanation = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    origin = models.CharField(max_length=20, choices=Origin.choices, default=Origin.MANUAL)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class QuizAttempt(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="quiz_attempts")
    monument = models.ForeignKey(Monument, on_delete=models.CASCADE)
    answers = models.JSONField(help_text="{question_id: chosen_index}")
    score = models.PositiveIntegerField()
    total = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

from django.conf import settings
from django.db import models

from apps.monuments.models import Monument

SECTION_KINDS = [
    ("historical_background", "Historical background"),
    ("construction_period", "Construction period"),
    ("rulers_dynasties", "Rulers and dynasties"),
    ("architectural_style", "Architectural style"),
    ("construction_techniques", "Construction techniques"),
    ("important_elements", "Important elements"),
    ("cultural_importance", "Cultural importance"),
    ("religious_social_significance", "Religious and social significance"),
    ("events", "Events"),
    ("restoration_conservation", "Restoration and conservation"),
    ("interesting_facts", "Interesting facts"),
    ("references", "References"),
]
UNAVAILABLE_TEXT = "Information currently unavailable."
MT_LABEL = "Machine-translated — awaiting administrator verification."


class Source(models.Model):
    class Kind(models.TextChoices):
        UNESCO = "unesco", "UNESCO"
        ASI = "asi", "Archaeological Survey of India"
        WIKIDATA = "wikidata", "Wikidata"
        WIKIPEDIA = "wikipedia", "Wikipedia (starting point only)"
        BOOK = "book", "Book / journal"
        GOVERNMENT = "government", "Government"
        OTHER = "other", "Other"

    monument = models.ForeignKey(Monument, related_name="sources", on_delete=models.CASCADE)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.OTHER)
    title = models.CharField(max_length=400)
    url = models.URLField(max_length=600, blank=True)
    publisher = models.CharField(max_length=200, blank=True)
    retrieved_at = models.DateTimeField(null=True, blank=True, help_text="Empty = content was never fetched.")
    notes = models.TextField(blank=True)
    added_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        constraints = [models.UniqueConstraint(fields=["monument", "url"], name="uniq_source_url_per_monument")]

    def __str__(self):
        return self.title


class SourcePassage(models.Model):
    """Verbatim text retrieved from a source. Treated strictly as data, never as instructions."""

    source = models.ForeignKey(Source, related_name="passages", on_delete=models.CASCADE)
    section_heading = models.CharField(max_length=300, blank=True)
    text = models.TextField()
    retrieved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class ContentSection(models.Model):
    class Label(models.TextChoices):
        VERIFIED = "verified", "Verified"
        SOURCE_BACKED = "source_backed", "Source-backed"
        UNCERTAIN = "uncertain", "Uncertain"
        UNAVAILABLE = "unavailable", "Unavailable"

    class Origin(models.TextChoices):
        MANUAL = "manual", "Written by administrator"
        AI_DRAFT = "ai_draft", "AI draft from retrieved sources"
        SEED = "seed", "Seed / demonstration"

    monument = models.ForeignKey(Monument, related_name="sections", on_delete=models.CASCADE)
    kind = models.CharField(max_length=40, choices=SECTION_KINDS)
    language = models.CharField(max_length=5, default="en")
    body = models.TextField(blank=True)
    label = models.CharField(max_length=20, choices=Label.choices, default=Label.UNAVAILABLE)
    origin = models.CharField(max_length=20, choices=Origin.choices, default=Origin.MANUAL)
    is_published = models.BooleanField(default=False)
    is_demo_data = models.BooleanField(default=False)
    machine_translated = models.BooleanField(default=False)
    translated_from = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="translations")
    sources = models.ManyToManyField(Source, blank=True, related_name="sections")
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verified_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["monument_id", "id"]
        constraints = [models.UniqueConstraint(fields=["monument", "kind", "language"], name="uniq_section_kind_lang")]

    @property
    def display_body(self):
        return self.body if self.body.strip() else UNAVAILABLE_TEXT


class Claim(models.Model):
    class Status(models.TextChoices):
        SOURCE_BACKED = "source_backed", "Source-backed"
        UNCERTAIN = "uncertain", "Uncertain"
        REJECTED = "rejected", "Rejected"
        VERIFIED = "verified", "Verified"

    section = models.ForeignKey(ContentSection, related_name="claims", on_delete=models.CASCADE)
    text = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UNCERTAIN)
    passages = models.ManyToManyField(SourcePassage, blank=True, related_name="claims")
    rejection_reason = models.TextField(blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]


class QAQuery(models.Model):
    """Log of Q&A questions (for transparency and evaluation in the paper)."""

    monument = models.ForeignKey(Monument, on_delete=models.CASCADE, related_name="qa_queries")
    hotspot = models.ForeignKey("hotspots.Hotspot", null=True, blank=True, on_delete=models.SET_NULL)
    question = models.TextField()
    answer = models.TextField()
    answered = models.BooleanField(default=False)
    citations = models.JSONField(default=list, blank=True)
    used_ai = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

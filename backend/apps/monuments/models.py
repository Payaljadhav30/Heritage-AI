from django.db import models
from django.utils.text import slugify

DEMO_LABEL = "Demonstration data — verify before official publication"


class Monument(models.Model):
    class Category(models.TextChoices):
        CAVE = "cave", "Rock-cut caves"
        TEMPLE = "temple", "Temple"
        FORT = "fort", "Fort"
        PALACE = "palace", "Palace / fortification"
        MONUMENT = "monument", "Monument"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.MONUMENT)
    state = models.CharField(max_length=100, blank=True, db_index=True)
    district = models.CharField(max_length=100, blank=True)
    period = models.CharField(max_length=120, blank=True, db_index=True, help_text="As stated by the cited source.")
    dynasty = models.CharField(max_length=200, blank=True)
    unesco_year = models.PositiveIntegerField(null=True, blank=True)
    summary = models.TextField(blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_demo_data = models.BooleanField(default=False, help_text="Shows the demonstration-data label until verified.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:200] or "monument"
            slug, i = base, 2
            while Monument.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, i = f"{base}-{i}", i + 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def demo_label(self):
        return DEMO_LABEL if self.is_demo_data else ""


class MonumentImage(models.Model):
    """An openly licensed image. Licence metadata is mandatory for display."""

    monument = models.ForeignKey(Monument, related_name="images", on_delete=models.CASCADE)
    image_url = models.URLField(max_length=600, blank=True)
    file = models.ImageField(upload_to="monument_images/", blank=True)
    caption = models.CharField(max_length=300, blank=True)
    source_url = models.URLField(max_length=600)
    creator = models.CharField(max_length=300)
    licence_name = models.CharField(max_length=100)
    licence_url = models.URLField(max_length=300, blank=True)
    is_primary = models.BooleanField(default=False)

    class Meta:
        ordering = ["-is_primary", "id"]

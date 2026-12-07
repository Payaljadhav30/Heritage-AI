from django.core.management.base import BaseCommand
from django.db import transaction

from apps.heritage.models import ContentSection, Source
from apps.monuments.models import Monument
from apps.monuments.seed_data import MONUMENTS, UNVERIFIED_NOTE


class Command(BaseCommand):
    help = "Idempotently seed the five demonstration monuments (labelled as demonstration data)."

    @transaction.atomic
    def handle(self, *args, **opts):
        created = 0
        for data in MONUMENTS:
            fields = {k: data[k] for k in ("category", "state", "district", "unesco_year", "summary")}
            m, was_created = Monument.objects.get_or_create(
                name=data["name"], defaults={**fields, "status": "published", "is_demo_data": True}
            )
            created += was_created
            sources = []
            for kind, title, url in data["sources"]:
                s, _ = Source.objects.get_or_create(
                    monument=m, url=url, defaults={"kind": kind, "title": title, "notes": UNVERIFIED_NOTE}
                )
                sources.append(s)
            sec, _ = ContentSection.objects.get_or_create(
                monument=m, kind="historical_background", language="en",
                defaults={
                    "body": data["summary"], "label": ContentSection.Label.UNCERTAIN,
                    "origin": ContentSection.Origin.SEED, "is_demo_data": True, "is_published": True,
                },
            )
            sec.sources.add(*sources)
        self.stdout.write(self.style.SUCCESS(f"Seed complete: {created} created, {len(MONUMENTS) - created} already present."))

from apps.jobs.services import register
from apps.monuments.models import Monument

from .models import Source
from .retrieval import fetch_source
from .services import draft_section


@register("heritage.fetch_sources")
def fetch_sources(ctx, monument_id, source_ids=None):
    qs = Source.objects.filter(monument_id=monument_id)
    if source_ids:
        qs = qs.filter(id__in=source_ids)
    results = {}
    for s in qs:
        ctx.check_cancel()
        ctx.stage(f"fetch {s.url}")
        try:
            n = fetch_source(s)
            results[s.id] = f"{n} passages"
            ctx.log(f"{s.title}: {n} passages")
        except Exception as exc:  # noqa: BLE001 - report every failure honestly
            results[s.id] = f"failed: {exc}"
            ctx.log(f"{s.title}: FAILED {exc}")
    return {"results": results}


@register("heritage.draft_sections")
def draft_sections(ctx, monument_id, kinds):
    m = Monument.objects.get(pk=monument_id)
    out = {}
    for kind in kinds:
        ctx.check_cancel()
        ctx.stage(f"draft {kind}")
        try:
            s = draft_section(m, kind)
            out[kind] = f"{s.claims.count()} claims, label={s.label}"
        except Exception as exc:  # noqa: BLE001
            out[kind] = f"failed: {exc}"
        ctx.log(f"{kind}: {out[kind]}")
    return out

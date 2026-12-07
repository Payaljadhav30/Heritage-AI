"""Background job: analyse every photo in a collection and build the collection report."""
import io

from django.conf import settings
from django.core.files.base import ContentFile

from apps.jobs.services import register
from apps.photocollections.models import Photo, PhotoCollection

from . import analysis
from .models import CollectionReport, PhotoAnalysis


def _make_processing_copy(photo):
    """Separate processing copy (EXIF-rotated JPEG). The original file is never touched."""
    if photo.processing_copy:
        return
    rgb = analysis.load_rgb(photo.original.path)
    buf = io.BytesIO()
    rgb.save(buf, "JPEG", quality=95)
    photo.processing_copy.save("p.jpg", ContentFile(buf.getvalue()), save=True)


@register("imaging.analyse_collection")
def analyse_collection(ctx, collection_id, feature_groups=False):
    t = settings.IMAGE_THRESHOLDS
    col = PhotoCollection.objects.get(pk=collection_id)
    photos = list(col.photos.order_by("id"))
    if not photos:
        raise ValueError("Collection has no photos to analyse.")
    ctx.stage(f"measuring {len(photos)} photos")
    seen = []  # (photo, phash) of non-duplicates
    for i, photo in enumerate(photos, 1):
        ctx.check_cancel()
        _make_processing_copy(photo)
        m = analysis.measure(photo.original.path)
        dup = None
        for other, ph in seen:
            if analysis.phash_distance(ph, m["phash"]) <= t["phash_duplicate_distance"]:
                dup = other
                break
        label, reasons = analysis.classify(m, t, dup.original_filename if dup else None)
        if not dup:
            seen.append((photo, m["phash"]))
        PhotoAnalysis.objects.update_or_create(
            photo=photo, defaults={**m, "label": label, "reasons": reasons, "duplicate_of": dup, "thresholds_used": t}
        )
        ctx.log(f"{i}/{len(photos)} {photo.original_filename}: {label}")
    groups = []
    if feature_groups and len(photos) <= 150:
        ctx.stage("ORB feature-match grouping (computed)")
        idx_groups, edges = analysis.orb_groups([p.processing_copy.path for p in photos])
        groups = [{"photo_ids": [photos[i].id for i in g], "size": len(g), "method": "computed (ORB)"} for g in idx_groups]
        ctx.log(f"{len(groups)} computed groups, {len(edges)} strong pairs")
    ctx.stage("collection report")
    report = build_report(col, t, groups)
    return {"report_id": report.id, "sufficiency": report.sufficiency}


def build_report(col, t, groups):
    rows = list(PhotoAnalysis.objects.filter(photo__collection=col))
    counts = {k: 0 for k, _ in PhotoAnalysis.Label.choices}
    for r in rows:
        counts[r.label] += 1
    total = col.photos.count()
    usable = counts["good"] + counts["acceptable"] + counts["needs_review"]
    low_res = sum(1 for r in rows if min(r.width, r.height) < t["warn_side_px"])
    with_exif = sum(1 for r in rows if r.has_exif)
    with_gps = sum(1 for r in rows if r.gps_lat is not None)
    totals = {"total": total, "analysed": len(rows), "usable": usable, "resolution_warnings": low_res,
              "with_exif": with_exif, "with_gps": with_gps, **counts}
    rec = []
    if usable < t["min_photos_for_reconstruction"]:
        suff, why = "insufficient", (f"Only {usable} usable photos; at least {t['min_photos_for_reconstruction']} are suggested "
                                     "before attempting reconstruction.")
        rec.append(f"Capture at least {t['min_photos_for_reconstruction'] - usable} more sharp, well-exposed photos.")
    elif usable < t["recommended_photos"]:
        suff, why = "borderline", (f"{usable} usable photos. Reconstruction may work, but {t['recommended_photos']}+ "
                                   "with strong overlap usually helps.")
    else:
        suff, why = "likely_sufficient_count", (f"{usable} usable photos meets the suggested count. This says nothing about "
                                                "overlap or coverage — only COLMAP registration will tell.")
    if counts["poor"]:
        rec.append(f"Retake or exclude {counts['poor']} poor photo(s) (see reasons per photo).")
    if counts["possible_duplicate"]:
        rec.append(f"Review {counts['possible_duplicate']} possible duplicate(s); near-identical views add little.")
    if low_res:
        rec.append(f"{low_res} photo(s) are below {t['warn_side_px']}px on the short side; use full camera resolution.")
    if with_exif < len(rows):
        rec.append("Some photos have no EXIF data (often stripped by messaging apps). Upload camera originals where possible.")
    rec.append("Walk around the monument taking overlapping photos (about 60–80% overlap) from several heights.")
    report, _ = CollectionReport.objects.update_or_create(
        collection=col,
        defaults={"totals": totals, "sufficiency": suff, "sufficiency_reason": why, "recommendations": rec,
                  "thresholds_used": t, "feature_groups": groups},
    )
    return report

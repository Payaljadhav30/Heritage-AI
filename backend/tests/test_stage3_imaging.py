import os

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.imaging import analysis
from apps.jobs.services import run_pending_now
from apps.photocollections.models import Photo, PhotoCollection

from . import images

pytestmark = pytest.mark.django_db


@pytest.fixture
def collection(monument, admin_user):
    return PhotoCollection.objects.create(monument=monument, title="Set A", created_by=admin_user)


def upload(client, col, files):
    return client.post(f"/api/collections/{col.id}/photos/", {"files": files}, format="multipart")


def test_upload_validation_and_analysis_labels(client_for, admin_user, collection, settings):
    c = client_for(admin_user)
    files = [
        images.to_upload(images.sharp(1), "sharp.jpg"),
        images.to_upload(images.blurry(2), "blurry.jpg"),
        images.to_upload(images.dark(3), "dark.jpg"),
        images.to_upload(images.overexposed(4), "bright.jpg"),
        images.to_upload(images.sharp(1), "dup.jpg", quality=80),  # same scene, re-encoded
        images.to_upload(images.small(5), "small.jpg"),
        SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain"),  # wrong type
        SimpleUploadedFile("evil.jpg", b"MZ\x90\x00 this is an exe" * 50, content_type="image/jpeg"),  # disguised
    ]
    r = upload(c, collection, files)
    assert r.status_code == 201, r.content
    assert len(r.data["accepted"]) == 6
    reasons = {x["file"]: x["reason"] for x in r.data["rejected"]}
    assert "not allowed" in reasons["notes.txt"]
    assert "not a valid image" in reasons["evil.jpg"]
    collection.refresh_from_db()
    assert collection.status == "photos_uploaded"

    # originals stored under random names, never the user's filename
    for p in Photo.objects.all():
        assert os.path.basename(p.original.name) != p.original_filename

    r = c.post(f"/api/collections/{collection.id}/analyse/", {"feature_groups": True}, format="json")
    assert r.status_code == 202
    jobs = run_pending_now()
    assert jobs[0].status == "succeeded", jobs[0].error

    labels = {p.original_filename: p.analysis.label for p in Photo.objects.select_related("analysis")}
    assert labels["sharp.jpg"] in ("good", "acceptable")
    assert labels["blurry.jpg"] == "poor"
    assert labels["dark.jpg"] == "poor"
    assert labels["bright.jpg"] == "poor"
    assert labels["dup.jpg"] == "possible_duplicate"
    assert labels["small.jpg"] == "poor"
    blurry = Photo.objects.get(original_filename="blurry.jpg").analysis
    assert any("blurry" in r for r in blurry.reasons)

    rep = c.get(f"/api/collections/{collection.id}/report/").data
    assert rep["totals"]["total"] == 6
    assert rep["sufficiency"] == "insufficient"
    assert rep["thresholds_used"]["blur_poor"] == settings.IMAGE_THRESHOLDS["blur_poor"]
    assert "not scientific" in rep["thresholds_note"]
    assert all(g["method"].startswith("computed") for g in rep["feature_groups"])

    # originals untouched; processing copies created separately
    p = Photo.objects.get(original_filename="sharp.jpg")
    assert p.processing_copy and p.processing_copy.path != p.original.path


def test_oversized_file_rejected(client_for, admin_user, collection, settings):
    settings.MAX_UPLOAD_MB = 0  # anything non-empty is too big
    r = upload(client_for(admin_user), collection, [images.to_upload(images.sharp(), "big.jpg")])
    assert r.status_code == 400 and "exceeds" in r.data["rejected"][0]["reason"]


def test_max_count(client_for, admin_user, collection, settings):
    settings.MAX_PHOTOS_PER_COLLECTION = 1
    r = upload(client_for(admin_user), collection, [images.to_upload(images.sharp(1), "a.jpg"),
                                                    images.to_upload(images.sharp(2), "b.jpg")])
    assert r.status_code == 400 and "Limit" in r.data["detail"]


def test_exact_duplicate_file_rejected(client_for, admin_user, collection):
    c = client_for(admin_user)
    data = images.to_upload(images.sharp(1), "a.jpg").read()
    upload(c, collection, [SimpleUploadedFile("a.jpg", data, "image/jpeg")])
    r = upload(c, collection, [SimpleUploadedFile("a2.jpg", data, "image/jpeg")])
    assert r.status_code == 400 and "already" in r.data["rejected"][0]["reason"]


def test_non_admin_cannot_upload(client_for, student, collection):
    r = upload(client_for(student), collection, [images.to_upload(images.sharp(), "a.jpg")])
    assert r.status_code == 403
    assert client_for().get(f"/api/collections/{collection.id}/").status_code == 401


def test_review_workflow_and_delete_lock(client_for, admin_user, collection):
    c = client_for(admin_user)
    upload(c, collection, [images.to_upload(images.sharp(i), f"{i}.jpg") for i in range(2)])
    assert c.post(f"/api/collections/{collection.id}/approve/").status_code == 409  # no analysis yet
    c.post(f"/api/collections/{collection.id}/analyse/")
    run_pending_now()
    assert c.post(f"/api/collections/{collection.id}/reject/", {}).status_code == 400  # reason required
    assert c.post(f"/api/collections/{collection.id}/submit-for-review/").status_code == 200
    r = c.post(f"/api/collections/{collection.id}/approve/", {"reason": "ok"})
    assert r.status_code == 200 and r.data["status"] == "approved"
    photo = collection.photos.first()
    assert c.delete(f"/api/photos/{photo.id}/").status_code == 409
    assert upload(c, collection, [images.to_upload(images.sharp(9), "late.jpg")]).status_code == 409


def test_delete_before_approval_removes_files(client_for, admin_user, collection):
    c = client_for(admin_user)
    upload(c, collection, [images.to_upload(images.sharp(), "a.jpg")])
    p = collection.photos.first()
    path = p.original.path
    assert c.delete(f"/api/photos/{p.id}/").status_code == 204
    assert not os.path.exists(path)



def test_classify_reports_thresholds():
    t = {"min_side_px": 1000, "warn_side_px": 1600, "blur_poor": 60, "blur_ok": 150, "brightness_dark": 50,
         "brightness_bright": 205, "clip_pct_poor": 20, "clip_pct_warn": 8, "phash_duplicate_distance": 6}
    m = {"width": 2000, "height": 1500, "blur_variance": 30, "brightness": 120, "overexposed_pct": 0, "underexposed_pct": 0}
    label, reasons = analysis.classify(m, t)
    assert label == "poor" and "below 60" in reasons[0]

"""Stage 4 tests.

Tests marked MOCK replace the COLMAP subprocess with a fake runner so failure and cancel
paths can be exercised without the tool. They are labelled as mocks and prove only the
orchestration logic, not COLMAP itself. The real COLMAP run is in test_real_colmap_* (skipped
if COLMAP is not installed) and in docs/RECONSTRUCTION_RESULTS.md.
"""
import shutil
from pathlib import Path

import pytest

from apps.jobs.services import run_pending_now
from apps.photocollections.models import Photo, PhotoCollection
from apps.reconstruction import services, tools
from apps.reconstruction.models import ReconstructionRun
from apps.reconstruction.runner import StageCancelled

from . import images

pytestmark = pytest.mark.django_db


@pytest.fixture
def approved(monument, admin_user, client_for):
    col = PhotoCollection.objects.create(monument=monument, title="Recon set", created_by=admin_user)
    c = client_for(admin_user)
    c.post(f"/api/collections/{col.id}/photos/", {"files": [images.to_upload(images.sharp(i), f"{i}.jpg") for i in range(4)]},
           format="multipart")
    c.post(f"/api/collections/{col.id}/analyse/")
    run_pending_now()
    col.refresh_from_db()
    col.status = "approved"
    col.save()
    return col


def test_guard_requires_approval(monument, admin_user):
    col = PhotoCollection.objects.create(monument=monument, title="x", created_by=admin_user)
    with pytest.raises(services.GuardError, match="approved"):
        services.resource_guard(col, "standard")


def test_guard_reports_missing_colmap(approved, settings, monkeypatch):
    monkeypatch.setattr(tools, "colmap_path", lambda: None)
    tools.detect.cache_clear()
    with pytest.raises(services.GuardError, match="Tool missing: COLMAP"):
        services.resource_guard(approved, "standard")
    tools.detect.cache_clear()


def test_guard_too_few_images(approved):
    if not tools.detect()["colmap"]["found"]:
        pytest.skip("COLMAP not installed")
    Photo.objects.filter(collection=approved).exclude(pk=approved.photos.first().pk).update(excluded=True)
    with pytest.raises(services.GuardError, match="Too few images"):
        services.resource_guard(approved, "standard")


def test_guard_blocks_high_on_low_ram(approved, settings):
    if not tools.detect()["colmap"]["found"]:
        pytest.skip("COLMAP not installed")
    settings.RECON_HIGH_MIN_RAM_GB = 10_000
    with pytest.raises(services.GuardError, match="High profile blocked"):
        services.resource_guard(approved, "high")
    assert services.resource_guard(approved, "high", high_override=True)["eligible_images"] == 4


def test_api_precheck_and_403(approved, client_for, admin_user, student):
    assert client_for(student).post("/api/reconstructions/", {"collection": approved.id}).status_code == 403
    r = client_for(admin_user).post("/api/reconstructions/precheck/", {"collection": approved.id}, format="json")
    assert r.status_code == 200 and "ok" in r.data


def test_system_tools_endpoint(client_for, admin_user, student):
    assert client_for(student).get("/api/system/tools/").status_code == 403
    r = client_for(admin_user).get("/api/system/tools/")
    assert r.status_code == 200 and "colmap" in r.data["tools"] and "ai" in r.data


# ---------------- MOCK subprocess tests (labelled) ----------------
def _fake_colmap(monkeypatch, fail_stage=None, cancel_stage=None, log=""):
    """MOCK: pretend COLMAP exists and succeeds/fails per stage."""
    monkeypatch.setattr(tools, "colmap_path", lambda: "/mock/colmap")
    monkeypatch.setattr(tools, "openmvs_paths", lambda: {b: None for b in tools.OPENMVS_BINARIES})
    if hasattr(tools.detect, "cache_clear"):
        tools.detect.cache_clear()
    monkeypatch.setattr(tools, "detect", lambda: {"colmap": {"found": True, "version": "mock", "all_flags_ok": True,
                                                             "flags_verified": {}}, "openmvs": {}, "notes": []})

    def fake_run(argv, cwd=None, timeout_s=0, on_line=None, should_cancel=None, **kw):
        sub = argv[1]
        if cancel_stage and sub == cancel_stage:
            raise StageCancelled("Cancelled by user")
        if fail_stage and sub == fail_stage:
            return 1, log or "MOCK failure output", 10.0
        if sub == "mapper":
            out = Path(argv[argv.index("--output_path") + 1]) / "0"
            out.mkdir(parents=True, exist_ok=True)
        if sub == "model_converter":
            d = Path(argv[argv.index("--output_path") + 1])
            imgs = "".join(f"{i} 1 0 0 0 0 0 {i} 1 p{i:06d}.jpg\n\n" for i in range(1, 5))
            (d / "images.txt").write_text(imgs)
            (d / "points3D.txt").write_text("".join(f"{i} {i*.1} 0 1 200 100 50 0.5\n" for i in range(50)))
        return 0, f"MOCK ok {sub}", 50.0

    monkeypatch.setattr(services, "run_command", fake_run)


def test_mock_sparse_only_success_keeps_point_cloud(approved, admin_user, monkeypatch):
    _fake_colmap(monkeypatch)
    run = services.create_run(approved, "preview", admin_user)
    run_pending_now()
    run.refresh_from_db()
    assert run.status == "completed", run.failure_reason
    assert run.result_kind == "sparse"
    assert run.registered_images == 4
    names = {s.name: s.status for s in run.stages.all()}
    assert names["densify"] == "skipped" and names["convert_glb"] == "completed"
    assert run.model_version.kind == "point_cloud" and run.model_version.origin == "local"
    assert "--SiftExtraction.use_gpu 0" in run.stages.get(name="feature_extraction").command
    assert "exhaustive_matcher" in run.stages.get(name="feature_matching").command
    assert run.model_version.quality_report.metrics["type"] == "point_cloud"
    assert run.model_version.coverage_report.camera_count == 4


def test_mock_mapper_failure_surfaces_reason(approved, admin_user, monkeypatch):
    _fake_colmap(monkeypatch, fail_stage="mapper", log="No good initial image pair found.")
    run = services.create_run(approved, "standard", admin_user)
    jobs = run_pending_now()
    run.refresh_from_db()
    assert run.status == "failed" and jobs[0].status == "failed"
    assert "No images registered" in run.failure_reason
    assert run.stages.get(name="sparse_mapping").status == "failed"
    assert not ReconstructionRun.objects.get(pk=run.pk).result_kind == "mesh"


def test_mock_cancel_mid_run(approved, admin_user, monkeypatch):
    _fake_colmap(monkeypatch, cancel_stage="exhaustive_matcher")
    run = services.create_run(approved, "standard", admin_user)
    jobs = run_pending_now()
    run.refresh_from_db()
    assert run.status == "cancelled" and jobs[0].status == "cancelled"
    assert run.stages.get(name="feature_matching").status == "cancelled"
    assert run.stages.get(name="feature_extraction").status == "completed"


def test_mock_resume_skips_completed_stages(approved, admin_user, monkeypatch):
    _fake_colmap(monkeypatch, fail_stage="mapper")
    run = services.create_run(approved, "standard", admin_user)
    run_pending_now()
    _fake_colmap(monkeypatch)  # tool "fixed"
    services.requeue(ReconstructionRun.objects.get(pk=run.pk), admin_user)
    jobs = run_pending_now()
    run.refresh_from_db()
    assert run.status == "completed"
    assert "skip (already completed): feature_extraction" in jobs[0].log


def test_mock_sequential_matcher_for_large_sets(approved, admin_user, monkeypatch, settings):
    _fake_colmap(monkeypatch)
    settings.RECON_EXHAUSTIVE_MAX_IMAGES = 2
    run = services.create_run(approved, "standard", admin_user)
    run_pending_now()
    assert "sequential_matcher" in run.stages.get(name="feature_matching").command


# ---------------- Real COLMAP (skipped without the tool) ----------------
@pytest.mark.skipif(shutil.which("colmap") is None, reason="COLMAP not installed")
def test_real_colmap_fails_honestly_on_unrelated_random_images(approved, admin_user):
    """REAL tool: 4 random synthetic textures share no geometry, so COLMAP must not 'succeed'."""
    tools.detect.cache_clear()
    run = services.create_run(approved, "preview", admin_user)
    run_pending_now()
    run.refresh_from_db()
    assert run.stages.get(name="feature_extraction").status == "completed"
    assert run.status == "failed"
    assert run.result_kind == "none"
    assert run.failure_reason

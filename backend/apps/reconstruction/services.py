"""Reconstruction orchestration: resource guard, stage loop, resume, failure reasons, result model."""
import shutil
import time
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.utils import timezone

from apps.jobs.services import JobCancelled, enqueue

from . import colmap_io, tools
from .backends import PROFILES, get_backend, openmvs_help_ok
from .models import CameraPose, ReconstructionRun, RunStage
from .runner import StageCancelled, StageTimeout, run_command


class GuardError(Exception):
    pass


def eligible_photos(collection, exclude_poor=True):
    qs = collection.photos.filter(excluded=False).select_related("analysis")
    photos = list(qs)
    if exclude_poor:
        photos = [p for p in photos if not hasattr(p, "analysis") or p.analysis.label not in ("poor", "possible_duplicate")]
    return photos


def resource_guard(collection, profile, high_override=False, exclude_poor=True):
    """Raise GuardError with a plain reason if the run should not start."""
    if collection.status != "approved":
        raise GuardError("Collection must be approved before reconstruction.")
    if profile not in PROFILES:
        raise GuardError(f"Unknown profile '{profile}'.")
    info = tools.detect()
    if not info["colmap"]["found"]:
        raise GuardError("Tool missing: COLMAP was not found. Install it or set COLMAP_PATH (see System → Tool check).")
    if not info["colmap"].get("all_flags_ok"):
        bad = {k: [f for f, ok in v.items() if not ok] for k, v in info["colmap"]["flags_verified"].items() if not all(v.values())}
        raise GuardError(f"Installed COLMAP does not support required flags: {bad}")
    n = len(eligible_photos(collection, exclude_poor))
    if n < 3:
        raise GuardError(f"Too few images: {n} eligible (need at least 3; {settings.IMAGE_THRESHOLDS['min_photos_for_reconstruction']}+ recommended).")
    if n > settings.RECON_MAX_IMAGES:
        raise GuardError(f"{n} images exceeds the configured cap of {settings.RECON_MAX_IMAGES} (RECON_MAX_IMAGES).")
    res = tools.resources()
    if res["disk_free_gb"] < settings.RECON_MIN_FREE_DISK_GB:
        raise GuardError(f"Not enough disk: {res['disk_free_gb']} GB free, need {settings.RECON_MIN_FREE_DISK_GB} GB.")
    if profile == "high" and res["ram_total_gb"] < settings.RECON_HIGH_MIN_RAM_GB and not high_override:
        raise GuardError(f"High profile blocked: {res['ram_total_gb']} GB RAM < {settings.RECON_HIGH_MIN_RAM_GB} GB. "
                         + PROFILES["high"]["warning"])
    return {"eligible_images": n, **res}


def create_run(collection, profile="standard", user=None, high_override=False, exclude_poor=True):
    guard = resource_guard(collection, profile, high_override, exclude_poor)
    run = ReconstructionRun.objects.create(
        collection=collection, profile=profile, high_override=high_override, created_by=user,
        parameters={**PROFILES[profile], "exclude_poor": exclude_poor, "guard": guard},
        image_count=guard["eligible_images"],
    )
    backend = get_backend(run.backend)
    for i, st in enumerate(backend.stages(run)):
        RunStage.objects.create(run=run, order=i, name=st.name)
    run.job = enqueue("reconstruction.run", {"run_id": run.id}, user=user,
                      timeout_s=settings.RECON_STAGE_TIMEOUT_S * len(backend.stages(run)))
    run.save(update_fields=["job"])
    return run


def requeue(run, user=None):
    """Retry / resume: completed stages are kept and skipped."""
    if run.status in (ReconstructionRun.Status.PENDING, ReconstructionRun.Status.PROCESSING):
        raise GuardError("Run is already queued or processing.")
    run.stages.exclude(status=RunStage.Status.COMPLETED).update(status=RunStage.Status.PENDING, message="", exit_code=None)
    run.status, run.failure_reason, run.finished_at = ReconstructionRun.Status.PENDING, "", None
    run.job = enqueue("reconstruction.run", {"run_id": run.id}, user=user,
                      timeout_s=settings.RECON_STAGE_TIMEOUT_S * run.stages.count())
    run.save()
    return run


def _prepare_images(run, ws, ctx):
    img_dir = ws / "images"
    img_dir.mkdir(parents=True, exist_ok=True)
    photos = eligible_photos(run.collection, run.parameters.get("exclude_poor", True))
    for p in photos:
        src = Path((p.processing_copy or p.original).path)
        dst = img_dir / f"p{p.id:06d}{src.suffix.lower() or '.jpg'}"
        if not dst.exists():
            shutil.copyfile(src, dst)
    run.image_count = len(photos)
    run.save(update_fields=["image_count"])
    return f"{len(photos)} images copied to workspace"


def _registered_images(ws):
    txt = ws / "sparse_txt" / "images.txt"
    return len(colmap_io.read_images_txt(txt)) if txt.exists() else 0


def _after_export(run, ws):
    poses = colmap_io.read_images_txt(ws / "sparse_txt" / "images.txt")
    CameraPose.objects.filter(run=run).delete()
    CameraPose.objects.bulk_create([
        CameraPose(run=run, image_name=p["name"], cx=p["center"][0], cy=p["center"][1], cz=p["center"][2],
                   dx=p["direction"][0], dy=p["direction"][1], dz=p["direction"][2]) for p in poses
    ])
    run.registered_images = len(poses)
    run.save(update_fields=["registered_images"])
    # sparse point cloud as PLY (always kept)
    pts = colmap_io.read_points3d_txt(ws / "sparse_txt" / "points3D.txt")
    import trimesh

    if len(pts):
        cloud = trimesh.PointCloud(pts[:, :3], colors=pts[:, 3:6].astype("uint8"))
        cloud.export(ws / "sparse_points.ply")
    msg = f"{len(poses)}/{run.image_count} images registered; {len(pts)} sparse points"
    if len(poses) < run.image_count:
        msg += f" (partial registration: {run.image_count - len(poses)} image(s) could not be placed)"
    return msg


def _find_mesh_output(ws):
    for name in ("scene_textured.obj", "scene_refined.ply", "scene_mesh.ply"):
        if (ws / name).exists():
            return ws / name
    return None


def _convert_glb(run, ws):
    """Create the ModelVersion: GLB mesh if a mesh exists, else the point cloud (labelled honestly)."""
    import trimesh

    from apps.models3d.models import ModelVersion
    from apps.models3d.services import simplify_and_export_glb

    mesh_path = _find_mesh_output(ws)
    mv_kwargs = dict(monument=run.collection.monument, origin=ModelVersion.Origin.LOCAL, run=run,
                     source_collection=run.collection, tool="COLMAP" + (" + OpenMVS" if mesh_path else ""),
                     tool_version=run.tool_versions.get("colmap", ""), platform=run.tool_versions.get("platform", ""),
                     produced_on=timezone.now().date(), created_by=run.created_by)
    if mesh_path:
        out = ws / "model.glb"
        log = simplify_and_export_glb(mesh_path, out)
        mv = ModelVersion(label=f"{run.collection.monument.name} — run #{run.id} ({run.profile})", kind="mesh",
                          file_format="glb", conversion_log=log, **mv_kwargs)
        with open(out, "rb") as fh:
            mv.display_file.save("model.glb", File(fh), save=False)
        run.result_kind = ReconstructionRun.ResultKind.MESH
    else:
        dense = ws / "scene_dense.ply"
        src = dense if dense.exists() else ws / "sparse_points.ply"
        if not src.exists():
            raise RuntimeError("No point cloud produced.")
        kind_label = "Point cloud only — mesh generation failed" if run.parameters.get("dense_attempted") else "Sparse point cloud only"
        mv = ModelVersion(label=f"{run.collection.monument.name} — run #{run.id} ({kind_label})", kind="point_cloud",
                          file_format="ply", notes=kind_label, **mv_kwargs)
        with open(src, "rb") as fh:
            mv.display_file.save("points.ply", File(fh), save=False)
        run.result_kind = (ReconstructionRun.ResultKind.POINT_CLOUD if run.parameters.get("dense_attempted")
                           else ReconstructionRun.ResultKind.SPARSE)
    mv.file_size_bytes = mv.display_file.size
    mv.save()
    run.save(update_fields=["result_kind"])
    trimesh.util.log.setLevel("ERROR")
    from apps.quality.tasks import generate_reports_for

    generate_reports_for(mv)
    return f"ModelVersion #{mv.id} created ({mv.kind})"


def execute_run(ctx, run_id):
    import platform

    run = ReconstructionRun.objects.select_related("collection__monument").get(pk=run_id)
    backend = get_backend(run.backend)
    info = backend.check_tools()
    ws = Path(settings.RECON_WORKSPACE) / f"run_{run.id}"
    ws.mkdir(parents=True, exist_ok=True)
    run.workspace = str(ws)
    run.status = ReconstructionRun.Status.PROCESSING
    run.started_at = run.started_at or timezone.now()
    run.tool_versions = {"colmap": info["colmap"].get("version", ""), "platform": f"{platform.system()} {platform.release()}",
                         "openmvs": {k: v["found"] for k, v in info["openmvs"].items()}}
    run.save()
    dense_possible = all(backend.tool_available(s) for s in backend.stages(run) if s.needs_dense and not s.optional)
    peak = run.peak_memory_mb or 0.0
    dense_failed = False
    try:
        for spec in backend.stages(run):
            st = RunStage.objects.get(run=run, name=spec.name)
            if st.status == RunStage.Status.COMPLETED:
                ctx.log(f"skip (already completed): {spec.name}")
                continue
            ctx.check_cancel()
            if spec.needs_dense and (not dense_possible or dense_failed):
                st.status = RunStage.Status.SKIPPED
                st.message = ("Skipped: required OpenMVS binaries not installed." if not dense_possible
                              else "Skipped: an earlier dense/mesh stage failed.")
                st.save()
                continue
            if not backend.tool_available(spec):
                if spec.optional:
                    st.status, st.message = RunStage.Status.SKIPPED, f"Skipped: optional tool {spec.tool} not installed."
                    st.save()
                    continue
                raise RuntimeError(f"Tool missing: {spec.tool}")
            ctx.stage(spec.name)
            st.status, st.started_at = RunStage.Status.RUNNING, timezone.now()
            st.save()
            t0 = time.monotonic()
            try:
                if spec.tool == "python":
                    msg = _prepare_images(run, ws, ctx) if spec.name == "prepare_images" else _convert_glb(run, ws)
                    st.message, st.exit_code = msg, 0
                else:
                    if spec.tool not in ("colmap", "python"):
                        ok, helptext = openmvs_help_ok(tools.openmvs_paths()[spec.tool])
                        if not ok:
                            raise RuntimeError(f"{spec.tool} --help did not show the expected -i/-o flags; not running it.")
                        run.parameters["dense_attempted"] = True
                        run.save(update_fields=["parameters"])
                    argv = backend.build_command(run, spec, ws)
                    st.command = " ".join(argv)
                    st.save(update_fields=["command"])
                    code, log, mem = run_command(argv, cwd=str(ws), timeout_s=settings.RECON_STAGE_TIMEOUT_S,
                                                 should_cancel=ctx.cancelled)
                    st.exit_code, st.log, st.peak_memory_mb = code, log, mem
                    peak = max(peak, mem)
                    if code != 0:
                        raise RuntimeError(_explain_failure(spec.name, code, log))
                    if spec.name == "sparse_mapping" and not (ws / "sparse" / "0").exists():
                        raise RuntimeError("No images registered: COLMAP could not build any model. "
                                           "Usually low overlap, too few distinct views, or textureless surfaces.")
                    if spec.name == "export_sparse":
                        st.message = _after_export(run, ws)
                        if run.registered_images is not None and run.registered_images < 3:
                            raise RuntimeError(f"Only {run.registered_images} images registered — not enough for a model.")
                st.status = RunStage.Status.COMPLETED
                run.last_completed_stage = spec.name
            except (StageCancelled, JobCancelled):
                st.status, st.message = RunStage.Status.CANCELLED, "Cancelled by user"
                raise
            except StageTimeout as exc:
                st.status, st.message = RunStage.Status.FAILED, f"Timeout: {exc}"
                if spec.needs_dense:
                    dense_failed = True
                else:
                    raise RuntimeError(st.message) from exc
            except Exception as exc:  # noqa: BLE001
                st.status, st.message = RunStage.Status.FAILED, str(exc)
                if spec.needs_dense and not spec.optional and spec.name != "undistort":
                    dense_failed = True  # keep sparse/point cloud
                elif spec.optional:
                    pass
                else:
                    raise
            finally:
                st.seconds = round(time.monotonic() - t0, 2)
                st.finished_at = timezone.now()
                st.save()
                run.peak_memory_mb = peak or None
                run.save(update_fields=["last_completed_stage", "peak_memory_mb"])
        run.status = ReconstructionRun.Status.COMPLETED
        if dense_failed and run.result_kind != ReconstructionRun.ResultKind.MESH:
            run.failure_reason = "Point cloud only — mesh generation failed. See the failed stage log."
    except (StageCancelled, JobCancelled):
        run.status = ReconstructionRun.Status.CANCELLED
        run.failure_reason = "Cancelled by user."
        run.finished_at = timezone.now()
        run.save()
        raise JobCancelled("Cancelled by user")
    except Exception as exc:  # noqa: BLE001
        run.status = ReconstructionRun.Status.FAILED
        run.failure_reason = str(exc)
        run.finished_at = timezone.now()
        run.save()
        raise
    run.finished_at = timezone.now()
    run.save()
    return {"run_id": run.id, "result_kind": run.result_kind, "registered_images": run.registered_images}


def _explain_failure(stage, code, log):
    low = log.lower()
    if "no space left" in low:
        return f"{stage} failed: disk full."
    if "bad_alloc" in low or "out of memory" in low or code in (-9, 137):
        return f"{stage} failed: ran out of memory (exit {code}). Try the Preview profile or fewer images."
    if stage == "sparse_mapping" and ("no good initial image pair" in low or "no images" in low):
        return "No images registered: COLMAP found no good initial image pair (low overlap or too few matches)."
    tail = "\n".join(log.splitlines()[-5:])
    return f"{stage} failed with exit code {code}. Last log lines:\n{tail}"

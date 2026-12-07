"""Model file conversion: any trimesh-readable mesh → simplified GLB. Point clouds → PLY."""
import shutil
import subprocess
from pathlib import Path

import numpy as np
import trimesh
from django.conf import settings

TARGET_FACES = 300_000  # viewer guideline: a few hundred thousand faces


def load_any(path):
    """Load a mesh / scene / point cloud with trimesh."""
    obj = trimesh.load(str(path), force=None, process=False)
    return obj


def simplify_and_export_glb(src, out, target_faces=TARGET_FACES):
    """Convert to GLB, decimating with fast-simplification if above target. Returns a log string."""
    log = []
    obj = trimesh.load(str(src), process=False)
    if isinstance(obj, trimesh.PointCloud):
        raise ValueError("Source is a point cloud, not a mesh.")
    scene = obj if isinstance(obj, trimesh.Scene) else trimesh.Scene(obj)
    total = sum(len(g.faces) for g in scene.geometry.values() if isinstance(g, trimesh.Trimesh))
    log.append(f"input faces: {total}")
    if total > target_faces:
        try:
            import fast_simplification

            ratio = 1 - target_faces / total
            for name, g in list(scene.geometry.items()):
                if isinstance(g, trimesh.Trimesh) and len(g.faces) > 1000:
                    has_tex = isinstance(g.visual, trimesh.visual.TextureVisuals) and g.visual.uv is not None
                    if has_tex:
                        log.append(f"{name}: textured — not decimated (UVs would be lost)")
                        continue
                    v, f = fast_simplification.simplify(np.asarray(g.vertices, dtype=np.float32),
                                                        np.asarray(g.faces, dtype=np.int32), target_reduction=ratio)
                    scene.geometry[name] = trimesh.Trimesh(v, f, process=False)
            log.append(f"decimated to ~{sum(len(g.faces) for g in scene.geometry.values())} faces (fast-simplification)")
        except ImportError:
            log.append("fast-simplification not installed — no decimation")
    scene.export(str(out), file_type="glb")
    log.append(f"GLB written: {Path(out).stat().st_size} bytes")
    gltfpack = settings.GLTFPACK_PATH or shutil.which("gltfpack")
    if gltfpack:
        packed = Path(out).with_suffix(".packed.glb")
        p = subprocess.run([gltfpack, "-i", str(out), "-o", str(packed), "-cc"], capture_output=True, text=True)
        if p.returncode == 0 and packed.exists():
            packed.replace(out)
            log.append(f"gltfpack compressed: {Path(out).stat().st_size} bytes")
        else:
            log.append(f"gltfpack failed (kept uncompressed): {p.stderr[-300:]}")
    else:
        log.append("gltfpack not installed — GLB not compressed")
    return "\n".join(log)


IMPORT_FORMATS = {"glb", "gltf", "obj", "ply"}


def prepare_import(path):
    """Return (display_path, kind, format, log) for an uploaded external model."""
    ext = Path(path).suffix.lower().lstrip(".")
    if ext not in IMPORT_FORMATS:
        raise ValueError(f"Unsupported format .{ext}. Allowed: {', '.join(sorted(IMPORT_FORMATS))}")
    obj = trimesh.load(str(path), process=False)
    if isinstance(obj, trimesh.PointCloud):
        out = Path(path).with_name(Path(path).stem + "_display.ply")
        obj.export(str(out))
        return out, "point_cloud", "ply", f"point cloud with {len(obj.vertices)} points"
    if isinstance(obj, trimesh.Scene) and not obj.geometry:
        raise ValueError("File contains no geometry.")
    if ext == "glb":
        return Path(path), "mesh", "glb", "GLB used as-is"
    out = Path(path).with_name(Path(path).stem + "_display.glb")
    log = simplify_and_export_glb(path, out)
    return out, "mesh", "glb", log

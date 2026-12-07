"""Detection of external reconstruction tools. Flags are verified from `--help`, never assumed."""
import os
import re
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

from django.conf import settings

OPENMVS_BINARIES = ["InterfaceCOLMAP", "DensifyPointCloud", "ReconstructMesh", "RefineMesh", "TextureMesh"]
COLMAP_REQUIRED_FLAGS = {
    "feature_extractor": ["--SiftExtraction.use_gpu", "--SiftExtraction.max_image_size", "--SiftExtraction.max_num_features"],
    "exhaustive_matcher": ["--SiftMatching.use_gpu"],
    "sequential_matcher": ["--SiftMatching.use_gpu", "--SequentialMatching.overlap"],
    "mapper": ["--database_path", "--image_path", "--output_path"],
    "model_converter": ["--output_type"],
    "image_undistorter": ["--output_type", "--max_image_size"],
}


def _run(cmd, timeout=30):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return (p.stdout or "") + (p.stderr or "")
    except (OSError, subprocess.TimeoutExpired) as exc:
        return f"__error__ {exc}"


def _find(name, extra_dirs):
    for d in extra_dirs:
        if d:
            for cand in (Path(d) / name, Path(d) / f"{name}.exe", Path(d) / f"{name}.bat"):
                if cand.exists():
                    return str(cand)
    return shutil.which(name)


def colmap_path():
    hint = settings.COLMAP_PATH
    if hint and Path(hint).is_file():
        return hint
    return _find("colmap", [hint] if hint else [])


def openmvs_paths():
    dirs = [settings.OPENMVS_BIN_DIR, "/usr/local/bin/OpenMVS", "/usr/bin/OpenMVS", r"C:\Program Files\OpenMVS"]
    return {b: _find(b, dirs) for b in OPENMVS_BINARIES}


@lru_cache(maxsize=1)
def detect():
    info = {"colmap": {"found": False}, "openmvs": {}, "gltfpack": None, "notes": []}
    exe = colmap_path()
    if exe:
        out = _run([exe, "help"])
        m = re.search(r"COLMAP\s+([\d.]+\S*)", out)
        cuda = None if "CUDA" not in out else ("without CUDA" not in out)
        flags = {}
        for sub, required in COLMAP_REQUIRED_FLAGS.items():
            h = _run([exe, sub, "--help"])
            flags[sub] = {f: (f in h) for f in required}
        info["colmap"] = {"found": True, "path": exe, "version": m.group(1) if m else "unknown",
                          "cuda_build": cuda, "flags_verified": flags,
                          "all_flags_ok": all(all(v.values()) for v in flags.values())}
        if cuda:
            info["notes"].append("COLMAP is a CUDA build; Heritage AI still forces use_gpu=0 for every stage.")
    else:
        info["notes"].append("COLMAP not found on PATH or COLMAP_PATH. Reconstruction cannot start.")
    mvs = openmvs_paths()
    info["openmvs"] = {b: {"found": bool(p), "path": p} for b, p in mvs.items()}
    if not all(mvs.values()):
        info["notes"].append("Some OpenMVS binaries are missing; dense/mesh stages will be skipped and the sparse point cloud kept.")
    info["gltfpack"] = _find("gltfpack", [settings.GLTFPACK_PATH]) if settings.GLTFPACK_PATH or shutil.which("gltfpack") else None
    try:
        import fast_simplification  # noqa: F401

        info["fast_simplification"] = True
    except ImportError:
        info["fast_simplification"] = False
    return info


def resources():
    import psutil

    vm = psutil.virtual_memory()
    settings.RECON_WORKSPACE.mkdir(parents=True, exist_ok=True)
    du = shutil.disk_usage(settings.RECON_WORKSPACE)
    return {"ram_total_gb": round(vm.total / 2**30, 1), "ram_available_gb": round(vm.available / 2**30, 1),
            "cpu_cores": os.cpu_count(), "disk_free_gb": round(du.free / 2**30, 1)}

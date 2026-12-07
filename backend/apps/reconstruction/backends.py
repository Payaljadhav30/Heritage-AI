"""Reconstruction backends.

`ReconstructionBackend` is the interface; `ColmapOpenMVSBackend` is the CPU implementation:
COLMAP (GPU off) for sparse SfM + undistortion, OpenMVS CPU stages for dense/mesh/texture
when — and only when — those binaries exist. COLMAP patch_match_stereo is never used (CUDA only).
"""
import shutil
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings

from . import tools

PROFILES = {
    "preview": {"max_image_size": 1200, "max_num_features": 4096, "densify_resolution_level": 3, "label": "Preview"},
    "standard": {"max_image_size": 1600, "max_num_features": 8192, "densify_resolution_level": 2, "label": "Standard"},
    "high": {"max_image_size": 3200, "max_num_features": 8192, "densify_resolution_level": 1, "label": "High",
             "warning": "Requires a more powerful machine or external processing. Not recommended on this laptop."},
}


@dataclass
class StageSpec:
    name: str
    tool: str  # "colmap", an OpenMVS binary name, or "python"
    optional: bool = False
    needs_dense: bool = False


class ReconstructionBackend:
    name = "base"

    def check_tools(self):
        raise NotImplementedError

    def stages(self, run):
        raise NotImplementedError

    def build_command(self, run, stage, ws):
        """Return argv list for external stages, or None for python stages."""
        raise NotImplementedError


class ColmapOpenMVSBackend(ReconstructionBackend):
    name = "colmap_openmvs"

    STAGES = [
        StageSpec("prepare_images", "python"),
        StageSpec("feature_extraction", "colmap"),
        StageSpec("feature_matching", "colmap"),
        StageSpec("sparse_mapping", "colmap"),
        StageSpec("export_sparse", "colmap"),
        StageSpec("undistort", "colmap", needs_dense=True),
        StageSpec("openmvs_interface", "InterfaceCOLMAP", needs_dense=True),
        StageSpec("densify", "DensifyPointCloud", needs_dense=True),
        StageSpec("reconstruct_mesh", "ReconstructMesh", needs_dense=True),
        StageSpec("refine_mesh", "RefineMesh", optional=True, needs_dense=True),
        StageSpec("texture_mesh", "TextureMesh", optional=True, needs_dense=True),
        StageSpec("convert_glb", "python"),
    ]

    def check_tools(self):
        return tools.detect()

    def stages(self, run):
        return list(self.STAGES)

    def build_command(self, run, stage, ws):
        p = PROFILES[run.profile]
        colmap = tools.colmap_path()
        mvs = tools.openmvs_paths()
        db, imgs, sparse, dense = str(ws / "database.db"), str(ws / "images"), ws / "sparse", ws / "dense"
        if stage.name == "feature_extraction":
            return [colmap, "feature_extractor", "--database_path", db, "--image_path", imgs,
                    "--ImageReader.single_camera", "0", "--ImageReader.camera_model", "SIMPLE_RADIAL",
                    "--SiftExtraction.use_gpu", "0", "--SiftExtraction.max_image_size", str(p["max_image_size"]),
                    "--SiftExtraction.max_num_features", str(p["max_num_features"])]
        if stage.name == "feature_matching":
            if run.image_count <= settings.RECON_EXHAUSTIVE_MAX_IMAGES:
                return [colmap, "exhaustive_matcher", "--database_path", db, "--SiftMatching.use_gpu", "0"]
            return [colmap, "sequential_matcher", "--database_path", db, "--SiftMatching.use_gpu", "0",
                    "--SequentialMatching.overlap", "15"]
        if stage.name == "sparse_mapping":
            sparse.mkdir(exist_ok=True)
            return [colmap, "mapper", "--database_path", db, "--image_path", imgs, "--output_path", str(sparse)]
        if stage.name == "export_sparse":
            (ws / "sparse_txt").mkdir(exist_ok=True)
            return [colmap, "model_converter", "--input_path", str(sparse / "0"), "--output_path", str(ws / "sparse_txt"),
                    "--output_type", "TXT"]
        if stage.name == "undistort":
            return [colmap, "image_undistorter", "--image_path", imgs, "--input_path", str(sparse / "0"),
                    "--output_path", str(dense), "--output_type", "COLMAP", "--max_image_size", str(p["max_image_size"])]
        if stage.name == "openmvs_interface":
            return [mvs["InterfaceCOLMAP"], "-i", str(dense), "-o", str(ws / "scene.mvs"),
                    "--image-folder", str(dense / "images"), "-w", str(ws)]
        if stage.name == "densify":
            return [mvs["DensifyPointCloud"], "-i", str(ws / "scene.mvs"), "-o", str(ws / "scene_dense.mvs"),
                    "--resolution-level", str(p["densify_resolution_level"]), "-w", str(ws)]
        if stage.name == "reconstruct_mesh":
            return [mvs["ReconstructMesh"], "-i", str(ws / "scene_dense.mvs"), "-o", str(ws / "scene_mesh.mvs"), "-w", str(ws)]
        if stage.name == "refine_mesh":
            return [mvs["RefineMesh"], "-i", str(ws / "scene_mesh.mvs"), "-o", str(ws / "scene_refined.mvs"),
                    "--resolution-level", "2", "-w", str(ws)]
        if stage.name == "texture_mesh":
            src = ws / "scene_refined.mvs" if (ws / "scene_refined.mvs").exists() else ws / "scene_mesh.mvs"
            return [mvs["TextureMesh"], "-i", str(src), "-o", str(ws / "scene_textured.mvs"), "--export-type", "obj", "-w", str(ws)]
        return None

    def tool_available(self, stage):
        if stage.tool == "python":
            return True
        if stage.tool == "colmap":
            return bool(tools.colmap_path())
        return bool(tools.openmvs_paths().get(stage.tool))


BACKENDS = {"colmap_openmvs": ColmapOpenMVSBackend}


def get_backend(name):
    return BACKENDS[name]()


def openmvs_help_ok(binary_path):
    """Verify an OpenMVS binary accepts the flags we pass (checked before use)."""
    if not binary_path or not shutil.which(binary_path) and not Path(binary_path).exists():
        return False, "binary not found"
    out = tools._run([binary_path, "--help"])
    ok = ("-i" in out or "--input-file" in out) and ("-o" in out or "--output-file" in out)
    return ok, out[:2000]

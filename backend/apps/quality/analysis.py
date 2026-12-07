"""Descriptive mesh statistics and capture-coverage analysis. No accuracy claims anywhere."""
import math
from pathlib import Path

import numpy as np
import trimesh

MESH_LIMITATIONS = (
    "These are geometric statistics of the file, not a measure of accuracy. Without ground-truth survey data "
    "nothing here says how closely the model matches the real monument. Units are model units unless an admin "
    "has calibrated the scale."
)
COVERAGE_LIMITATIONS = (
    "Based only on camera positions that COLMAP registered. Unregistered photos are not counted. The analysis "
    "assumes the monument is near the centre of the cameras and treats the vertical axis as COLMAP's -Y. "
    "It indicates under-represented viewing directions, not missing surface detail."
)


def _merge(obj):
    if isinstance(obj, trimesh.Scene):
        meshes = [g for g in obj.dump(concatenate=False) if isinstance(g, trimesh.Trimesh)] if hasattr(obj, "dump") else []
        if not meshes:
            meshes = [g for g in obj.geometry.values() if isinstance(g, trimesh.Trimesh)]
        return trimesh.util.concatenate(meshes) if meshes else None, obj
    return obj, None


def mesh_report(path):
    path = Path(path)
    obj = trimesh.load(str(path), process=False)
    size = path.stat().st_size
    fmt = path.suffix.lower().lstrip(".")
    if isinstance(obj, trimesh.PointCloud):
        ext = obj.bounds[1] - obj.bounds[0]
        metrics = {"type": "point_cloud", "points": int(len(obj.vertices)), "bounding_box": [round(float(x), 4) for x in ext],
                   "has_colours": obj.colors is not None and len(obj.colors) > 0, "file_size_bytes": size, "format": fmt}
        findings = [f"Point cloud with {len(obj.vertices):,} points.",
                    "No surfaces: area, watertightness and face checks do not apply."]
        return metrics, findings
    mesh, scene = _merge(obj)
    if mesh is None or len(mesh.faces) == 0:
        return {"type": "empty", "file_size_bytes": size, "format": fmt}, ["The file contains no triangle faces."]
    faces = mesh.faces
    v = mesh.vertices
    tri = v[faces]
    areas = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    degenerate = int((areas <= 1e-12).sum())
    comps = mesh.split(only_watertight=False) if len(faces) < 2_000_000 else []
    ext = mesh.bounds[1] - mesh.bounds[0]
    has_tex = False
    geoms = scene.geometry.values() if scene is not None else [obj]
    for g in geoms:
        vis = getattr(g, "visual", None)
        if isinstance(vis, trimesh.visual.TextureVisuals) and getattr(vis, "uv", None) is not None:
            has_tex = True
    watertight = bool(mesh.is_watertight)
    metrics = {
        "type": "mesh", "vertices": int(len(v)), "faces": int(len(faces)), "surface_area": round(float(areas.sum()), 6),
        "bounding_box": [round(float(x), 6) for x in ext], "components": len(comps) if comps else None,
        "watertight": watertight, "winding_consistent": bool(mesh.is_winding_consistent),
        "degenerate_faces": degenerate, "has_texture": has_tex, "file_size_bytes": size, "format": fmt,
        "volume": round(float(mesh.volume), 6) if watertight else None,
    }
    f = [f"{len(v):,} vertices and {len(faces):,} triangular faces."]
    f.append("Closed surface (watertight)." if watertight else
             "Not watertight: the surface has holes or open edges. Normal for photogrammetry of monuments (ground, unseen sides).")
    if comps and len(comps) > 1:
        f.append(f"{len(comps)} separate pieces. Small floating pieces are often reconstruction noise.")
    if degenerate:
        f.append(f"{degenerate} degenerate (zero-area) faces. Harmless for viewing; could be cleaned.")
    if len(faces) > 500_000:
        f.append("More than 500k faces: may be slow on low-end devices. Consider simplification.")
    f.append("Has a texture." if has_tex else "No texture: shown with vertex colours or a plain material.")
    return metrics, f


def coverage(poses, sectors=12):
    """poses: list of dicts with center/direction. Returns analysis dict."""
    if not poses:
        return {"camera_count": 0, "sectors": [], "elevation": {}, "suggestions": ["No registered cameras."], "cameras": []}
    C = np.array([p["center"] for p in poses], dtype=float)
    D = np.array([p["direction"] for p in poses], dtype=float)
    centre = np.median(C, axis=0)
    # Estimate the point the cameras look at: least-squares closest point to all view rays.
    A = np.zeros((3, 3))
    b = np.zeros(3)
    for c, d in zip(C, D):
        d = d / (np.linalg.norm(d) or 1)
        P = np.eye(3) - np.outer(d, d)
        A += P
        b += P @ c
    try:
        target = np.linalg.solve(A, b)
        if not np.all(np.isfinite(target)) or np.linalg.norm(target - centre) > 10 * (np.ptp(C, axis=0).max() + 1e-9):
            target = centre
    except np.linalg.LinAlgError:
        target = centre
    rel = C - target
    up = np.array([0.0, -1.0, 0.0])  # COLMAP convention: y points down
    horiz = rel - np.outer(rel @ up, up)
    az = (np.degrees(np.arctan2(horiz[:, 2], horiz[:, 0])) + 360) % 360
    width = 360 / sectors
    counts = [int(((az >= i * width) & (az < (i + 1) * width)).sum()) for i in range(sectors)]
    elev = np.degrees(np.arcsin(np.clip((rel @ up) / (np.linalg.norm(rel, axis=1) + 1e-12), -1, 1)))
    elevation = {"min_deg": round(float(elev.min()), 1), "max_deg": round(float(elev.max()), 1),
                 "median_deg": round(float(np.median(elev)), 1)}
    mean = len(poses) / sectors
    sug = []
    empty = [i for i, c in enumerate(counts) if c == 0]
    sparse = [i for i, c in enumerate(counts) if 0 < c < max(1, 0.35 * mean)]
    if empty:
        sug.append(f"{len(empty)} of {sectors} directions around the monument have no registered photos "
                   f"(sectors {', '.join(f'{int(i*width)}–{int((i+1)*width)}°' for i in empty)}).")
    if sparse:
        sug.append(f"{len(sparse)} direction(s) have few photos; add overlapping shots there.")
    if elevation["max_deg"] - elevation["min_deg"] < 15:
        sug.append("Photos were taken from nearly one height. Add higher and lower viewpoints for roofs and bases.")
    if not sug:
        sug.append("Registered cameras are spread around all directions. Coverage of fine detail is not assessed.")
    cams = [{"c": [round(float(x), 4) for x in c], "d": [round(float(x), 4) for x in d]} for c, d in zip(C, D)][:2000]
    sector_rows = [{"from_deg": int(i * width), "to_deg": int((i + 1) * width), "cameras": c} for i, c in enumerate(counts)]
    return {"camera_count": len(poses), "sectors": sector_rows, "elevation": elevation, "suggestions": sug, "cameras": cams,
            "target": [round(float(x), 4) for x in target]}


def compare(path_a, path_b, samples=20000):
    """Relative difference between two meshes (after centring and scale-normalising). Not absolute."""
    def norm_mesh(p):
        m, _ = _merge(trimesh.load(str(p), process=False))
        if m is None or isinstance(m, trimesh.PointCloud):
            raise ValueError("Comparison needs two meshes.")
        c = m.bounds.mean(axis=0)
        s = float(np.linalg.norm(m.bounds[1] - m.bounds[0])) or 1.0
        m = m.copy()
        m.apply_translation(-c)
        m.apply_scale(1 / s)
        return m

    a, b = norm_mesh(path_a), norm_mesh(path_b)
    pa, _ = trimesh.sample.sample_surface(a, min(samples, max(100, len(a.faces))), seed=1)
    pb, _ = trimesh.sample.sample_surface(b, min(samples, max(100, len(b.faces))), seed=2)
    from scipy.spatial import cKDTree

    dab = cKDTree(pb).query(pa)[0]
    dba = cKDTree(pa).query(pb)[0]
    return {
        "relative_chamfer": round(float(dab.mean() + dba.mean()) / 2, 6),
        "relative_hausdorff": round(float(max(dab.max(), dba.max())), 6),
        "p95_relative": round(float(np.percentile(np.concatenate([dab, dba]), 95)), 6),
        "units": "fraction of each model's bounding-box diagonal",
        "faces_a": int(len(a.faces)), "faces_b": int(len(b.faces)),
    }


def approx_distance(p1, p2, metres_per_unit):
    return math.dist(p1, p2) * metres_per_unit

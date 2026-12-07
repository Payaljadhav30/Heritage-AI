import io

import numpy as np
import pytest
import trimesh
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.models3d.models import ModelVersion
from apps.quality import analysis

pytestmark = pytest.mark.django_db


def _export(mesh, ext):
    return mesh.export(file_type=ext)


def test_cube_report(tmp_path):
    p = tmp_path / "cube.ply"
    trimesh.creation.box(extents=(2, 2, 2)).export(p)
    m, findings = analysis.mesh_report(p)
    assert m["vertices"] == 8 and m["faces"] == 12
    assert m["watertight"] is True and m["components"] == 1 and m["degenerate_faces"] == 0
    assert m["surface_area"] == pytest.approx(24.0)
    assert m["volume"] == pytest.approx(8.0)
    assert m["bounding_box"] == [2.0, 2.0, 2.0]
    assert any("watertight" in f for f in findings)


def test_sphere_report(tmp_path):
    p = tmp_path / "sphere.ply"
    trimesh.creation.icosphere(subdivisions=3, radius=1.0).export(p)
    m, _ = analysis.mesh_report(p)
    assert m["faces"] == 1280 and m["watertight"]
    assert m["surface_area"] == pytest.approx(4 * np.pi, rel=0.02)
    assert m["volume"] == pytest.approx(4 / 3 * np.pi, rel=0.03)


def test_broken_mesh_report(tmp_path):
    box = trimesh.creation.box()
    faces = box.faces[:-2]  # remove two faces -> hole
    v = np.vstack([box.vertices, [[5, 5, 5], [5, 5, 5], [5, 5, 5]]])  # degenerate triangle far away
    faces = np.vstack([faces, [[8, 9, 10]]])
    broken = trimesh.Trimesh(v, faces, process=False)
    p = tmp_path / "broken.ply"
    broken.export(p)
    m, findings = analysis.mesh_report(p)
    assert m["watertight"] is False
    assert m["degenerate_faces"] == 1
    assert m["components"] >= 2
    assert m["volume"] is None
    assert any("Not watertight" in f for f in findings) and any("degenerate" in f for f in findings)


def test_coverage_detects_missing_sides():
    # 8 cameras on the +x half only, looking at origin; y is "down" in COLMAP frame
    poses = []
    for ang in np.linspace(-80, 80, 8):
        a = np.radians(ang)
        c = np.array([10 * np.cos(a), 0, 10 * np.sin(a)])
        poses.append({"center": c.tolist(), "direction": (-c / np.linalg.norm(c)).tolist()})
    cov = analysis.coverage(poses)
    assert cov["camera_count"] == 8
    empty = [s for s in cov["sectors"] if s["cameras"] == 0]
    assert len(empty) >= 5
    assert any("no registered photos" in s for s in cov["suggestions"])
    assert any("one height" in s for s in cov["suggestions"])


def test_compare_relative_difference(tmp_path):
    a, b = tmp_path / "a.ply", tmp_path / "b.ply"
    trimesh.creation.box().export(a)
    trimesh.creation.box().export(b)
    same = analysis.compare(a, b)
    trimesh.creation.icosphere().export(b)
    diff = analysis.compare(a, b)
    assert same["relative_chamfer"] < diff["relative_chamfer"]
    assert "fraction" in diff["units"]


# ---- API: import with provenance, publish, hotspots ----
def _glb_upload(name="m.glb"):
    data = trimesh.creation.box().export(file_type="glb")
    return SimpleUploadedFile(name, data, "model/gltf-binary")


def test_import_requires_provenance_and_labels(client_for, admin_user, monument):
    c = client_for(admin_user)
    r = c.post("/api/models/import/", {"monument": monument.id, "file": _glb_upload()}, format="multipart")
    assert r.status_code == 400 and "Provenance" in r.data["detail"]
    r = c.post("/api/models/import/", {"monument": monument.id, "origin": "demo_sample", "file": _glb_upload()}, format="multipart")
    assert r.status_code == 400 and "Attribution" in r.data["detail"]
    r = c.post("/api/models/import/", {"monument": monument.id, "file": _glb_upload(), "tool": "Meshroom", "tool_version": "2023.3",
                                       "platform": "Windows 11"}, format="multipart")
    assert r.status_code == 201
    assert r.data["provenance_text"] == "Reconstructed externally with Meshroom 2023.3."
    assert r.data["origin"] == "external"
    r = c.post("/api/models/import/", {"monument": monument.id, "origin": "demo_sample", "file": _glb_upload("g.glb"),
                                       "attribution": "Gateway model by X, CC BY 4.0"}, format="multipart")
    assert r.data["provenance_text"].startswith("Demo sample model")
    q = c.get(f"/api/models/{r.data['id']}/quality/").data
    assert q["metrics"]["faces"] == 12 and "not a measure of accuracy" in q["limitations"]


def test_import_obj_converted_to_glb(client_for, admin_user, monument):
    obj = trimesh.creation.icosphere().export(file_type="obj")
    r = client_for(admin_user).post("/api/models/import/", {
        "monument": monument.id, "tool": "Blender", "file": SimpleUploadedFile("s.obj", obj.encode() if isinstance(obj, str) else obj)},
        format="multipart")
    assert r.status_code == 201 and r.data["file_format"] == "glb"


def test_import_rejects_bad_file(client_for, admin_user, monument):
    r = client_for(admin_user).post("/api/models/import/", {
        "monument": monument.id, "tool": "x", "file": SimpleUploadedFile("bad.glb", b"not a model")}, format="multipart")
    assert r.status_code == 400
    r = client_for(admin_user).post("/api/models/import/", {
        "monument": monument.id, "tool": "x", "file": SimpleUploadedFile("bad.exe", b"MZ")}, format="multipart")
    assert r.status_code == 400


def test_visitor_sees_only_published_models_and_hotspots(client_for, admin_user, monument):
    c = client_for(admin_user)
    mv = c.post("/api/models/import/", {"monument": monument.id, "tool": "Meshroom", "file": _glb_upload()}, format="multipart").data
    h = c.post("/api/hotspots/", {"model_version": mv["id"], "title": "Main pillar", "category": "pillar",
                                  "position": [0.5, 0.2, 0.1], "purpose": "Supports the roof."}, format="json")
    assert h.status_code == 201, h.content
    v = client_for()
    assert v.get(f"/api/models/{mv['id']}/").status_code == 404
    assert v.get("/api/hotspots/").data["count"] == 0
    c.post(f"/api/models/{mv['id']}/publish/", {"publish": True}, format="json")
    assert v.get(f"/api/models/{mv['id']}/").status_code == 200
    assert v.get(f"/api/hotspots/?model_version={mv['id']}").data["results"][0]["title"] == "Main pillar"
    assert v.post("/api/hotspots/", {}, format="json").status_code == 401
    assert v.get(f"/api/models/{mv['id']}/coverage/").status_code == 403  # researcher/admin only


def test_hotspot_position_validation(client_for, admin_user, monument):
    mv = ModelVersion.objects.create(monument=monument, label="m", origin="external", tool="t")
    r = client_for(admin_user).post("/api/hotspots/", {"model_version": mv.id, "title": "x", "position": [1, 2]}, format="json")
    assert r.status_code == 400


def test_tour_and_scale(client_for, admin_user, monument):
    c = client_for(admin_user)
    mv = ModelVersion.objects.create(monument=monument, label="m", origin="external", tool="t", status="published")
    ids = [c.post("/api/hotspots/", {"model_version": mv.id, "title": f"H{i}", "position": [i, 0, 0]}, format="json").data["id"]
           for i in range(3)]
    t = c.post("/api/tours/", {"model_version": mv.id, "title": "Intro", "stop_hotspot_ids": [ids[2], ids[0]],
                               "is_published": True}, format="json")
    assert [s["hotspot"] for s in t.data["stops"]] == [ids[2], ids[0]]
    s = c.post("/api/scale/", {"model_version": mv.id, "point_a": [0, 0, 0], "point_b": [2, 0, 0], "real_distance_m": 10},
               format="json")
    assert s.data["metres_per_unit"] == 5
    r = c.post(f"/api/scale/{s.data['id']}/measure/", {"a": [0, 0, 0], "b": [0, 3, 0]}, format="json")
    assert r.data["approx_distance_m"] == 15 and "Approximate" in r.data["label"]

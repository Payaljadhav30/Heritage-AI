import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.heritage.models import ContentSection, Source
from apps.quizzes.models import Question

from . import images

pytestmark = pytest.mark.django_db


def gps_jpeg(lat, lon):
    """Real JPEG with EXIF GPS written by Pillow."""
    img = Image.fromarray(images.sharp(7))
    exif = Image.Exif()

    def dms(v):
        v = abs(v)
        d = int(v)
        m = int((v - d) * 60)
        s = round(((v - d) * 60 - m) * 60, 4)
        return (float(d), float(m), float(s))

    exif[0x8825] = {1: "N" if lat >= 0 else "S", 2: dms(lat), 3: "E" if lon >= 0 else "W", 4: dms(lon)}
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    return SimpleUploadedFile("gps.jpg", buf.getvalue(), "image/jpeg")


def test_contribution_requires_consent_and_valid_image(client_for, student, monument):
    c = client_for(student)
    r = c.post("/api/contributions/", {"photo": images.to_upload(images.sharp()), "contributor_name": "Asha",
                                       "consent_given": False}, format="multipart")
    assert r.status_code == 400 and "consent" in str(r.data).lower()
    r = c.post("/api/contributions/", {"photo": SimpleUploadedFile("x.jpg", b"nope"), "contributor_name": "Asha",
                                       "consent_given": True}, format="multipart")
    assert r.status_code == 400


def test_gps_suggests_but_never_auto_approves(client_for, student, admin_user, monument):
    monument.latitude, monument.longitude = 18.5196, 73.8554
    monument.save()
    r = client_for(student).post("/api/contributions/", {"photo": gps_jpeg(18.5200, 73.8560), "contributor_name": "Asha",
                                                         "consent_given": True, "licence": "CC BY 4.0"}, format="multipart")
    assert r.status_code == 201, r.content
    assert r.data["status"] == "pending"
    assert r.data["suggested_monument"] == monument.id
    assert r.data["monument"] is None
    assert abs(r.data["gps_lat"] - 18.52) < 0.001
    cid = r.data["id"]
    a = client_for(admin_user)
    assert client_for(student).post(f"/api/contributions/{cid}/moderate/", {"status": "approved"}).status_code == 403
    assert a.post(f"/api/contributions/{cid}/moderate/", {"status": "approved"}).status_code == 400  # monument not chosen
    assert a.post(f"/api/contributions/{cid}/moderate/", {"status": "rejected"}).status_code == 400  # reason needed
    r = a.post(f"/api/contributions/{cid}/moderate/", {"status": "approved", "monument": monument.id})
    assert r.data["status"] == "approved"
    assert [h["to_status"] for h in r.data["history"]] == ["pending", "approved"]


def test_contributor_sees_only_own(client_for, make_user):
    a, b = make_user("ca", role="contributor"), make_user("cb", role="contributor")
    client_for(a).post("/api/contributions/", {"photo": images.to_upload(images.sharp()), "contributor_name": "A",
                                               "consent_given": True}, format="multipart")
    assert client_for(b).get("/api/contributions/").data["count"] == 0
    assert client_for().get("/api/contributions/").status_code == 401
    r = client_for(make_user("rs", role="researcher")).post("/api/contributions/", {}, format="multipart")
    assert r.status_code == 403


def _verified_with_question(monument):
    s = Source.objects.create(monument=monument, title="S", url="https://e.org")
    sec = ContentSection.objects.create(monument=monument, kind="events", body="Built in 1700.", label="verified", is_published=True)
    sec.sources.add(s)
    q = Question.objects.create(monument=monument, source_section=sec, text="When?", choices=["1600", "1700"], correct_index=1,
                                status="approved")
    return sec, q


def test_quiz_attempt_scoring_dashboard_achievements_pdfs(client_for, student, monument):
    sec, q = _verified_with_question(monument)
    c = client_for(student)
    assert c.get("/api/learning/dashboard/").data["achievements"] == []
    r = c.post(f"/api/monuments/{monument.slug}/quiz/attempts/", {"answers": {str(q.id): 1}}, format="json")
    assert r.status_code == 201 and r.data["score"] == 1 and r.data["total"] == 1
    c.post("/api/learning/complete-section/", {"section": sec.id}, format="json")
    c.post("/api/learning/favourites/", {"monument": monument.slug}, format="json")
    d = c.get("/api/learning/dashboard/").data
    codes = {a["code"] for a in d["achievements"]}
    assert codes == {"first_quiz", "perfect_score"}  # only what was actually earned
    assert d["progress"][0]["completed_sections"] == 1 and d["saved_monuments"][0]["monument__slug"] == monument.slug
    for url in ("/api/reports/study.pdf", "/api/reports/passport.pdf"):
        r = c.get(url)
        assert r.status_code == 200 and b"".join(r.streaming_content).startswith(b"%PDF")


def test_learning_endpoints_permissions(client_for, make_user, monument):
    assert client_for().get("/api/learning/dashboard/").status_code == 401
    assert client_for(make_user("r1", role="researcher")).get("/api/learning/dashboard/").status_code == 403
    assert client_for(make_user("t1", role="teacher")).get("/api/learning/dashboard/").status_code == 200
    assert client_for(make_user("s9", role="student")).get(f"/api/monuments/{monument.slug}/quiz/class-report/").status_code == 403
    assert client_for(make_user("t2", role="teacher")).get(f"/api/monuments/{monument.slug}/quiz/class-report/").status_code == 200


def test_cannot_complete_unverified_section(client_for, student, monument):
    sec = ContentSection.objects.create(monument=monument, kind="events", body="x", label="source_backed", is_published=True)
    assert client_for(student).post("/api/learning/complete-section/", {"section": sec.id}, format="json").status_code == 404


def test_question_must_use_verified_section(client_for, admin_user, monument):
    sec = ContentSection.objects.create(monument=monument, kind="events", body="x", label="uncertain")
    r = client_for(admin_user).post("/api/questions/", {"monument": monument.id, "source_section": sec.id, "text": "Q",
                                                         "choices": ["a", "b"], "correct_index": 0}, format="json")
    assert r.status_code == 400

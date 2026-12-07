import pytest
from django.core.management import call_command

from apps.jobs import services
from apps.jobs.models import Job
from apps.monuments.models import Monument

pytestmark = pytest.mark.django_db


# ---- Auth ------------------------------------------------------------------
def test_register_login_refresh_me(client_for):
    c = client_for()
    r = c.post("/api/auth/register/", {"username": "asha", "email": "a@x.test", "password": "Str0ng-pass-123", "role": "student"})
    assert r.status_code == 201, r.content
    r = c.post("/api/auth/token/", {"username": "asha", "password": "Str0ng-pass-123"})
    assert r.status_code == 200
    access, refresh = r.data["access"], r.data["refresh"]
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me = c.get("/api/auth/me/")
    assert me.status_code == 200 and me.data["role"] == "student"
    r = client_for().post("/api/auth/token/refresh/", {"refresh": refresh})
    assert r.status_code == 200 and "access" in r.data


def test_cannot_self_register_as_admin(client_for):
    r = client_for().post("/api/auth/register/", {"username": "evil", "password": "Str0ng-pass-123", "role": "admin"})
    assert r.status_code == 400


def test_weak_password_rejected(client_for):
    r = client_for().post("/api/auth/register/", {"username": "weak", "password": "123", "role": "student"})
    assert r.status_code == 400


def test_bad_token_rejected(client_for):
    c = client_for()
    c.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")
    assert c.get("/api/auth/me/").status_code == 401


def test_demo_admin_requires_env(monkeypatch, django_user_model):
    from django.core.management.base import CommandError

    monkeypatch.delenv("DEMO_ADMIN_USERNAME", raising=False)
    monkeypatch.delenv("DEMO_ADMIN_PASSWORD", raising=False)
    with pytest.raises(CommandError):
        call_command("create_demo_admin")
    monkeypatch.setenv("DEMO_ADMIN_USERNAME", "demoadmin")
    monkeypatch.setenv("DEMO_ADMIN_PASSWORD", "Str0ng-pass-123")
    call_command("create_demo_admin")
    u = django_user_model.objects.get(username="demoadmin")
    assert u.role == "admin" and u.is_superuser


# ---- Role permissions ---------------------------------------------------------
def test_visitor_reads_but_cannot_write_monuments(client_for, monument):
    c = client_for()
    assert c.get("/api/monuments/").status_code == 200
    assert c.post("/api/monuments/", {"name": "X"}).status_code == 401


@pytest.mark.parametrize("role", ["student", "teacher", "researcher", "contributor"])
def test_non_admin_roles_cannot_create_monument(client_for, make_user, role):
    r = client_for(make_user(f"u_{role}", role=role)).post("/api/monuments/", {"name": "X"})
    assert r.status_code == 403


def test_admin_can_create_monument(client_for, admin_user):
    r = client_for(admin_user).post("/api/monuments/", {"name": "New Temple", "category": "temple", "state": "Odisha"})
    assert r.status_code == 201 and r.data["slug"] == "new-temple"


def test_draft_monuments_hidden_from_visitors(client_for, admin_user):
    Monument.objects.create(name="Secret Draft", status="draft")
    assert client_for().get("/api/monuments/secret-draft/").status_code == 404
    assert client_for(admin_user).get("/api/monuments/secret-draft/").status_code == 200


def test_admin_user_endpoint_denied_to_student(client_for, student, admin_user):
    assert client_for(student).get("/api/admin/users/").status_code == 403
    assert client_for(admin_user).get("/api/admin/users/").status_code == 200


# ---- Monument API -----------------------------------------------------------
def test_monument_search_filter_pagination(client_for):
    for i in range(15):
        Monument.objects.create(name=f"Fort {i}", category="fort", state="Maharashtra", status="published")
    Monument.objects.create(name="Sun Temple", category="temple", state="Odisha", period="13th century", status="published")
    c = client_for()
    r = c.get("/api/monuments/")
    assert r.data["count"] == 16 and len(r.data["results"]) == 12 and r.data["next"]
    assert c.get("/api/monuments/?search=sun").data["count"] == 1
    assert c.get("/api/monuments/?category=temple").data["count"] == 1
    assert c.get("/api/monuments/?state=odisha").data["count"] == 1
    assert c.get("/api/monuments/?period=13th").data["count"] == 1


# ---- Seed -------------------------------------------------------------------
def test_seed_is_idempotent_and_labelled():
    call_command("seed_demo")
    call_command("seed_demo")
    assert Monument.objects.count() == 5
    for m in Monument.objects.all():
        assert m.is_demo_data and m.demo_label.startswith("Demonstration data")
        assert m.sources.exists()
        assert all(s.retrieved_at is None for s in m.sources.all())  # never claims it fetched anything
        assert not m.images.exists()  # no images without verified licences


# ---- Job lifecycle ------------------------------------------------------------
def test_job_success():
    job = services.enqueue("system.echo", {"message": "hi"})
    assert job.status == "queued"
    services.run_pending_now()
    job.refresh_from_db()
    assert job.status == "succeeded" and job.result == {"echo": "hi"} and "stage: echo" in job.log


def test_job_failure_and_retry():
    job = services.enqueue("system.echo", {"fail": True}, max_attempts=2)
    services.run_pending_now()
    job.refresh_from_db()
    assert job.status == "queued" and job.attempts == 1  # scheduled for retry
    Job.objects.filter(pk=job.pk).update(run_after=None)
    services.run_pending_now()
    job.refresh_from_db()
    assert job.status == "failed" and job.attempts == 2 and "Requested failure" in job.error


def test_cancel_queued_job():
    job = services.enqueue("system.echo", {})
    services.request_cancel(job)
    job.refresh_from_db()
    assert job.status == "cancelled"
    assert services.run_pending_now() == []


def test_cancel_running_job():
    job = services.enqueue("system.echo", {"sleep_s": 5})
    claimed = services.claim_next()
    Job.objects.filter(pk=claimed.pk).update(cancel_requested=True)
    services.execute_job(claimed.pk)
    job.refresh_from_db()
    assert job.status == "cancelled"


def test_lock_prevents_double_claim():
    services.enqueue("system.echo", {})
    assert services.claim_next(wid="w1") is not None
    assert services.claim_next(wid="w2") is None


def test_stale_lock_reclaimed():
    from datetime import timedelta

    from django.utils import timezone

    job = services.enqueue("system.echo", {}, timeout_s=1)
    services.claim_next()
    Job.objects.filter(pk=job.pk).update(locked_at=timezone.now() - timedelta(seconds=120))
    assert services.reclaim_stale() == 1
    job.refresh_from_db()
    assert job.status == "failed" and "lock expired" in job.error


def test_unknown_job_kind_rejected():
    with pytest.raises(ValueError):
        services.enqueue("does.not.exist")


def test_api_docs_available(client_for):
    assert client_for().get("/api/docs/").status_code == 200
    assert client_for().get("/api/schema/").status_code == 200

import shutil
import tempfile

import pytest
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _isolated_media(settings):
    d = tempfile.mkdtemp(prefix="heritage-media-")
    settings.MEDIA_ROOT = d
    from pathlib import Path

    settings.RECON_WORKSPACE = Path(d) / "runs"
    settings.WORKER_MODE = "db"
    yield
    shutil.rmtree(d, ignore_errors=True)


@pytest.fixture
def make_user(db, django_user_model):
    def _make(username="u", role="student", **kw):
        u = django_user_model(username=username, role=role, email=f"{username}@example.test", **kw)
        u.set_password("Str0ng-pass-123")
        u.save()
        return u

    return _make


@pytest.fixture
def client_for():
    def _client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user)
        return c

    return _client


@pytest.fixture
def admin_user(make_user):
    return make_user("admin1", role="admin")


@pytest.fixture
def student(make_user):
    return make_user("student1", role="student")


@pytest.fixture
def monument(db):
    from apps.monuments.models import Monument

    return Monument.objects.create(name="Test Fort", category="fort", state="Maharashtra", status="published")

"""Optional Celery adapter (WORKER_MODE=celery).

Celery is NOT a required dependency. Install `celery redis` and run:
    celery -A apps.jobs.celery_adapter worker --pool=solo -l info      (native Windows)
The task simply calls the same `execute_job` used by the DB worker.
"""
import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

try:
    from celery import Celery
except ImportError:  # pragma: no cover - optional
    Celery = None

app = None
if Celery is not None:
    import django

    django.setup()
    from django.conf import settings

    app = Celery("heritage_ai", broker=settings.CELERY_BROKER_URL)

    @app.task(name="heritage.execute_job")
    def execute_job_task(job_id):
        from .services import execute_job

        execute_job(job_id)


def dispatch(job_id):
    if app is None:
        raise RuntimeError("WORKER_MODE=celery but Celery is not installed. pip install celery redis, or use WORKER_MODE=db.")
    app.send_task("heritage.execute_job", args=[job_id])

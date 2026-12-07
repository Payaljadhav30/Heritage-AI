"""Job queue service layer.

Both WORKER_MODE=db (management command `run_worker`) and WORKER_MODE=celery call
`execute_job(job_id)`, so behaviour is identical in both modes.
"""
import logging
import socket
import os
import threading
import time
import traceback
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from .models import Job

log = logging.getLogger(__name__)

_HANDLERS = {}


class JobCancelled(Exception):
    """Raised inside a handler when cancellation was requested."""


class JobContext:
    """Passed to every handler: logging, stage reporting and cancel checks."""

    def __init__(self, job):
        self.job = job

    def log(self, line):
        stamp = timezone.now().strftime("%H:%M:%S")
        Job.objects.filter(pk=self.job.pk).update(log=_append(self.job.pk, f"[{stamp}] {line}"))
        log.info("job %s: %s", self.job.pk, line)

    def stage(self, name):
        Job.objects.filter(pk=self.job.pk).update(current_stage=name)
        self.log(f"stage: {name}")

    def cancelled(self):
        return Job.objects.filter(pk=self.job.pk, cancel_requested=True).exists()

    def check_cancel(self):
        if self.cancelled():
            raise JobCancelled("Cancelled by user")


def _append(pk, line):
    current = Job.objects.filter(pk=pk).values_list("log", flat=True).first() or ""
    text = (current + "\n" + line) if current else line
    return text[-200_000:]


def register(kind):
    def deco(fn):
        _HANDLERS[kind] = fn
        return fn

    return deco


def handlers():
    return dict(_HANDLERS)


def enqueue(kind, payload=None, user=None, max_attempts=1, timeout_s=None, priority=0):
    if kind not in _HANDLERS:
        _autodiscover()
    if kind not in _HANDLERS:
        raise ValueError(f"Unknown job kind: {kind}")
    job = Job.objects.create(
        kind=kind,
        payload=payload or {},
        created_by=user if (user and user.is_authenticated) else None,
        max_attempts=max_attempts,
        timeout_s=timeout_s or settings.JOB_DEFAULT_TIMEOUT_S,
        priority=priority,
    )
    if settings.WORKER_MODE == "celery":
        from .celery_adapter import dispatch

        dispatch(job.pk)
    return job


def request_cancel(job):
    if job.status == Job.Status.QUEUED:
        job.status = Job.Status.CANCELLED
        job.finished_at = timezone.now()
        job.cancel_requested = True
        job.save(update_fields=["status", "finished_at", "cancel_requested"])
    elif job.status == Job.Status.RUNNING:
        job.cancel_requested = True
        job.save(update_fields=["cancel_requested"])
    return job


def worker_id():
    return f"{socket.gethostname()}:{os.getpid()}:{threading.get_ident()}"


def reclaim_stale():
    """Jobs whose worker died (lock older than timeout + grace) are re-queued or failed."""
    now = timezone.now()
    n = 0
    for job in Job.objects.filter(status=Job.Status.RUNNING, locked_at__isnull=False):
        if job.locked_at + timedelta(seconds=job.timeout_s + 60) < now:
            if job.attempts < job.max_attempts:
                job.status = Job.Status.QUEUED
            else:
                job.status = Job.Status.FAILED
                job.finished_at = now
            job.error = (job.error + "\n" if job.error else "") + "Worker lock expired (timeout or worker crash)."
            job.locked_by = ""
            job.locked_at = None
            job.save()
            n += 1
    return n


def claim_next(kinds=None, wid=None):
    """Atomically claim the next queued job. Portable: uses a conditional UPDATE."""
    wid = wid or worker_id()
    now = timezone.now()
    qs = Job.objects.filter(status=Job.Status.QUEUED).exclude(run_after__gt=now)
    if kinds:
        qs = qs.filter(kind__in=kinds)
    for candidate in qs.order_by("-priority", "created_at").values_list("pk", flat=True)[:10]:
        with transaction.atomic():
            updated = Job.objects.filter(pk=candidate, status=Job.Status.QUEUED).update(
                status=Job.Status.RUNNING, locked_by=wid, locked_at=now, started_at=now, attempts=F("attempts") + 1
            )
        if updated:
            return Job.objects.get(pk=candidate)
    return None


def execute_job(job_id):
    """Run one claimed job to a terminal (or re-queued) state."""
    _autodiscover()
    job = Job.objects.get(pk=job_id)
    if job.status == Job.Status.QUEUED:  # celery path: claim it here
        now = timezone.now()
        if not Job.objects.filter(pk=job.pk, status=Job.Status.QUEUED).update(
            status=Job.Status.RUNNING, locked_by=worker_id(), locked_at=now, started_at=now, attempts=F("attempts") + 1
        ):
            return
        job.refresh_from_db()
    if job.status != Job.Status.RUNNING:
        return
    ctx = JobContext(job)
    handler = _HANDLERS.get(job.kind)
    started = time.monotonic()
    try:
        if handler is None:
            raise RuntimeError(f"No handler registered for job kind '{job.kind}'")
        ctx.check_cancel()
        result = handler(ctx, **(job.payload or {})) or {}
        job.refresh_from_db()
        job.status = Job.Status.SUCCEEDED
        job.result = result if isinstance(result, dict) else {"value": result}
        job.error = ""
    except JobCancelled as exc:
        job.refresh_from_db()
        job.status = Job.Status.CANCELLED
        job.error = str(exc)
    except Exception as exc:  # noqa: BLE001 - every failure must be recorded, never hidden
        job.refresh_from_db()
        job.error = f"{type(exc).__name__}: {exc}\n{traceback.format_exc(limit=5)}"
        if job.attempts < job.max_attempts and not job.cancel_requested:
            job.status = Job.Status.QUEUED
            job.run_after = timezone.now() + timedelta(seconds=10 * job.attempts)
        else:
            job.status = Job.Status.FAILED
    job.locked_by = ""
    job.locked_at = None
    if job.is_terminal:
        job.finished_at = timezone.now()
    job.save()
    ctx.log(f"finished with status={job.status} in {time.monotonic() - started:.1f}s")
    return job


def run_pending_now(kinds=None, limit=100):
    """Synchronously drain the queue (used by tests and `run_worker --once`)."""
    done = []
    for _ in range(limit):
        job = claim_next(kinds)
        if not job:
            break
        done.append(execute_job(job.pk))
    return done


_DISCOVERED = False


def _autodiscover():
    global _DISCOVERED
    if _DISCOVERED:
        return
    from django.apps import apps
    import importlib

    for cfg in apps.get_app_configs():
        if cfg.name.startswith("apps."):
            try:
                importlib.import_module(f"{cfg.name}.tasks")
            except ModuleNotFoundError as exc:
                if exc.name != f"{cfg.name}.tasks":
                    raise
    _DISCOVERED = True

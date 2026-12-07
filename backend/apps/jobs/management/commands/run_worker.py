import time

from django.core.management.base import BaseCommand

from apps.jobs import services


class Command(BaseCommand):
    help = "DB-backed background worker (WORKER_MODE=db). Polls the Job table, locks, runs, retries."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Drain the queue once and exit.")
        parser.add_argument("--interval", type=float, default=2.0, help="Polling interval in seconds.")
        parser.add_argument("--kinds", default="", help="Comma-separated job kinds to handle (default: all).")

    def handle(self, *args, **opts):
        services._autodiscover()
        kinds = [k for k in opts["kinds"].split(",") if k] or None
        wid = services.worker_id()
        self.stdout.write(f"Worker {wid} started. Kinds: {kinds or 'all'}. Handlers: {sorted(services.handlers())}")
        while True:
            services.reclaim_stale()
            job = services.claim_next(kinds, wid)
            if job:
                self.stdout.write(f"Running {job}")
                job = services.execute_job(job.pk)
                self.stdout.write(f"Done {job}")
                continue
            if opts["once"]:
                break
            time.sleep(opts["interval"])

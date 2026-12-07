from apps.jobs.services import register

from .services import execute_run


@register("reconstruction.run")
def run_reconstruction(ctx, run_id):
    return execute_run(ctx, run_id)

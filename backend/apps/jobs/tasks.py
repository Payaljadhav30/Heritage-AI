"""Built-in diagnostic job kinds (used by tests and the System page)."""
import time

from .services import register


@register("system.echo")
def echo(ctx, message="", sleep_s=0, fail=False):
    ctx.stage("echo")
    ctx.log(f"message: {message}")
    end = time.monotonic() + float(sleep_s)
    while time.monotonic() < end:
        ctx.check_cancel()
        time.sleep(0.05)
    if fail:
        raise RuntimeError("Requested failure")
    return {"echo": message}

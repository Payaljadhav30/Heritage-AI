"""Subprocess runner: hard timeout, streamed log, cancel, peak memory (psutil)."""
import subprocess
import time

import psutil


class StageTimeout(Exception):
    pass


class StageCancelled(Exception):
    pass


def run_command(argv, cwd=None, timeout_s=3600, on_line=None, should_cancel=None, poll_s=0.5):
    """Run argv (list, never a shell string). Returns (exit_code, log_text, peak_rss_mb)."""
    lines = []
    peak = 0.0
    proc = subprocess.Popen(argv, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1,
                            errors="replace")
    ps = psutil.Process(proc.pid)
    start = time.monotonic()
    import threading

    def reader():
        for line in proc.stdout:
            line = line.rstrip()
            lines.append(line)
            if on_line:
                on_line(line)

    t = threading.Thread(target=reader, daemon=True)
    t.start()
    try:
        while proc.poll() is None:
            try:
                rss = ps.memory_info().rss + sum(c.memory_info().rss for c in ps.children(recursive=True))
                peak = max(peak, rss / 2**20)
            except psutil.Error:
                pass
            if should_cancel and should_cancel():
                _kill(proc)
                raise StageCancelled("Cancelled by user")
            if time.monotonic() - start > timeout_s:
                _kill(proc)
                raise StageTimeout(f"Stage exceeded timeout of {timeout_s}s")
            time.sleep(poll_s)
    finally:
        t.join(timeout=5)
    return proc.returncode, "\n".join(lines[-4000:]), round(peak, 1)


def _kill(proc):
    try:
        parent = psutil.Process(proc.pid)
        for c in parent.children(recursive=True):
            c.kill()
        parent.kill()
    except psutil.Error:
        pass

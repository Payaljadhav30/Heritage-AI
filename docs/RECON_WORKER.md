# Running reconstruction on a separate worker (optional)

The laptop runs everything by default (`WORKER_MODE=db`, `python manage.py run_worker`). If COLMAP/OpenMVS are hard to install on Windows, run the worker in WSL2 or Docker against the **same database and media folder**.

## WSL2 (recommended on Windows)
```bash
sudo apt-get install -y colmap   # CPU build
# OpenMVS: build v2.3.0 from source (see docs/RECONSTRUCTION_RESULTS.md), then:
export OPENMVS_BIN_DIR=/opt/openMVS/make/bin
cd /mnt/c/path/to/Heritage-AI/backend
python manage.py run_worker
```
Point `DATABASE_URL` and `MEDIA_ROOT` at the same files the Windows backend uses. SQLite over `/mnt/c` works for one worker. Use PostgreSQL if you need more.

## Docker sketch
```dockerfile
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y colmap python3-venv python3-pip && rm -rf /var/lib/apt/lists/*
# Add an OpenMVS build stage or copy prebuilt binaries into /opt/openMVS/bin
WORKDIR /app
COPY backend/ /app/
RUN python3 -m venv /venv && /venv/bin/pip install -r requirements.txt
ENV OPENMVS_BIN_DIR=/opt/openMVS/bin WORKER_MODE=db
CMD ["/venv/bin/python", "manage.py", "run_worker"]
```
Mount the media folder and pass `DATABASE_URL`. This Dockerfile is a sketch and **has not been built or tested**.

## Hand-off
The worker claims jobs with a conditional database UPDATE, so several workers never take the same job. Each stage's command, exit code, log and peak memory are stored on `RunStage`. **System check** in the admin UI shows which tools the server can see.

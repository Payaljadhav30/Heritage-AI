# Project Tirtha — Reuse Report

> Stage 0 deliverable. Written from the actual repositories, cloned (shallow) on 2026-12-07:
> - `project-tirtha/tirtha-public` @ `9edd1d0` (commit date 2026-12-01)
> - `project-tirtha/tirtha-recon` @ `08e209c` (commit date 2026-11-22)
>
> Paper: Shivottam & Mishra, *Tirtha — An Automated Platform to Crowdsource Images and Create 3D Models of Heritage Sites*, Web3D '23, doi:10.1145/3611314.3615904.
>
> **No Tirtha code has been copied into Sanskriti Vision.** This report decides what could be reused and how.
> **This is not legal advice.** Items marked ⚠ should be confirmed with your project guide or institution.

## 1. Summary

| Question | Answer |
|---|---|
| Licence of both repos | **AGPL-3.0-or-later** (copyright Project Tirtha, SMLab, NISER) |
| Reconstruction methods actually used | COLMAP (SfM) → **FastGS Gaussian Splatting** (current main path); nerfstudio Splatfacto and FRGS (fvdb) as alternative GS backends; **AliceVision/Meshroom** for the mesh path. **No OpenMVS.** Plus an experimental VGGT runner (Meta). |
| GPU dependency | All Gaussian-splatting backends and VGGT need CUDA. COLMAP and AliceVision wrappers pass GPU flags that can be turned off. Image checks are CPU only. |
| Fits our CPU-only laptop? | Only the COLMAP wrapper, model I/O, timeout runner and image-check ideas. Everything Gaussian-splatting is excluded by the master prompt (A2). |
| Recommendation | **Copy nothing. Do a clean-room reimplementation** of a few ideas, credit Tirtha in docs and the paper, and keep our code under our own licence. |

## 2. AGPL-3.0 in plain language

- You may use, study, change and share AGPL code freely.
- **If you copy or link AGPL code into your program and distribute it, or let people use it over a network (a website), your whole combined program must also be released under AGPL-3.0**, with full source code offered to every user of the site.
- You must keep Tirtha's copyright and licence notices, and mark what you changed.
- If you only **read** the code, learn the ideas, and write your own code from scratch, the AGPL does not apply to your code. Ideas and algorithms aren't covered by copyright, only the actual code is.
- Using a program **as a separate tool** (calling COLMAP as a subprocess, for example) does not make your code AGPL. Each tool keeps its own licence.

What this means for Sanskriti Vision:
- If we copied even one Tirtha file into the Django backend, the whole Sanskriti Vision web app would have to be released as AGPL-3.0, with source code available to anyone who uses the site.
- ⚠ Releasing your final-year project under AGPL may be fine (it's open source), but confirm with your guide/institution: some colleges, or your own plans, may need a different licence or keep the code private.
- A clean-room approach avoids the question entirely. That's what I recommend.

## 3. tirtha-recon — file by file

Package dependencies: numpy, scipy, plyfile, psutil, rich. It's Linux only (`Operating System :: POSIX :: Linux`, and uv environments are pinned to Linux x86_64).

| File | What it does | Licence | GPU? | Reuse? | Why |
|---|---|---|---|---|---|
| `colmap.py` (~1000 lines) | Builds COLMAP command argument lists for extraction, matching, mapping, alignment and continuing a model | AGPL | Flags only (`SiftExtraction.use_gpu`, `SiftMatching.use_gpu`, `Mapper.ba_use_gpu`); these can be set to 0 | **Idea only** | Good pattern: build argv lists, never shell strings. We write our own simpler builder with GPU flags hard-set to 0. |
| `proc.py` | Runs long subprocesses with a hard timeout and streamed output | AGPL | No | **Idea only** | We need exactly this (stage timeouts, logs). It's simple to write ourselves with `subprocess.Popen` and `psutil`. |
| `colmap_model_io.py` | Reads/writes COLMAP sparse models (.bin/.txt) using numpy | AGPL; two helpers follow COLMAP's BSD-3 `read_write_model.py` | No | **No. Use COLMAP's own BSD-3 script or `pycolmap` instead** | COLMAP's official `scripts/python/read_write_model.py` is BSD-3 and does the same job. We can use it with its notice kept. |
| `sparse_model.py` | Reads camera intrinsics and poses, projects points | AGPL | No | **Idea only** | Needed for our coverage report. We write it on top of the BSD-3 COLMAP reader. |
| `align_up.py` | Estimates the "up" direction from camera orientations | AGPL | No | **Idea only (optional)** | Helps the viewer auto-orient models. Small to reimplement if needed. |
| `dataset.py` | Copies a site's images into a COLMAP working folder with stable relative paths | AGPL | No | **Idea only** | Same need, trivial to write. |
| `completion.py` | Merges models that COLMAP splits into several pieces (COLMAP 4.2.1) | AGPL | Minor | **No** | Advanced; outside our scope. |
| `backends.py` | Interface every reconstruction backend implements (prerun check, stages) | AGPL | Mentions GPU checks | **Idea only** | Confirms our `ReconstructionBackend` design. We define our own interface. |
| `fastgs.py`, `frgs.py`, `splatfacto.py` | Gaussian-splatting training backends | AGPL; FastGS's rasteriser is under the Inria/MPII **non-commercial** licence | **CUDA required** | **No** | GPU-only, and Gaussian Splatting is excluded by A2. |
| `gs_frame.py`, `gaussian_cut.py`, `spatial_crop.py`, `splat_transform.py` | Post-processing for Gaussian-splat PLYs | AGPL | Indirect | **No** | Only useful with splats. |
| `masks.py` | Placeholder for mask generation (SAM3 intended) | AGPL | Yes (SAM3) | **No** | Deep-learning inference is excluded by A2. |
| `alicevision.py` (~1460 lines) | Meshroom/AliceVision command wrapper (mesh pipeline) | AGPL; AliceVision itself MPL-2.0 | AliceVision depth maps normally need CUDA | **No** | We use OpenMVS for the CPU dense/mesh path instead. |
| `utils.py` | Logger and helpers | AGPL | No | **No** | Generic. |
| `lab/*` | CLI experiment harness (TOML configs, run manifests) | AGPL | No | **Idea only** | Recording a manifest of every run (parameters, tool versions, timings) is a good idea for our paper's results table. |
| `tests/*` | Tests for command building and numeric functions, run without GPU or binaries | AGPL | No | **Idea only** | Same approach for our "mocked subprocess" tests (labelled as mocks). |

## 4. tirtha-public — by area

Stack: Django 5.2 (single `tirtha` app), Celery with RabbitMQ, PostgreSQL in production, React/Vite frontend, MapLibre map, i18n in English, Hindi and Odia.

| Area / files | What it does | Licence | GPU? | Reuse? | Why |
|---|---|---|---|---|---|
| `tirtha_bk/tirtha/models.py` (~1550 lines) | Sites, images, contributions, runs, stages | AGPL | No | **Idea only** | Useful to compare against our ERD (for example a per-stage `RunStage` table). We design our own models. |
| `tirtha_bk/tirtha/imageops.py` | Sharpness and exposure **measured as numbers, not verdicts**; NudeNet safety check (ONNX on CPU) | AGPL; NudeNet MIT | **No** (explicitly CPU) | **Idea only** | Strongly matches our honesty rule: store measurements, apply thresholds at query time. We write our own OpenCV code. NudeNet is optional (MIT, separate package) if contributions need safety checks. |
| `tirtha_bk/tirtha/workers/base.py`, `workers/gsops.py`, `tasks.py`, `celery.py` | Reconstruction orchestration on Celery queues (`ingest` and `recon`) | AGPL | `recon` queue assumes a GPU host | **Idea only** | Confirms separating light jobs (image analysis) from heavy jobs (reconstruction). Our DB worker can do the same with a `kind` filter. |
| `tirtha_bk/tirtha/run_vggt.py`, `nn_models/vggt` (submodule) | Meta's VGGT neural reconstruction | Meta's VGGT licence (header points to it) | **CUDA required** | **No** | Deep-learning inference; GPU only. |
| `tirtha_bk/tirtha/api/*`, `views/*`, `admin/*` | REST API, upload views, Django admin | AGPL | No | **No** | We have our own DRF design. |
| `tirtha_bk/tirtha/turntable.py`, `videoops.py`, `overpass.py`, `email_utils.py` | Turntable videos, video frame extraction, OpenStreetMap lookup, emails | AGPL | No | **No** | Outside our scope. |
| `frontend/src/components/*`, `utils/imageValidation.js`, `utils/batchUpload.js` | Splat viewer, client-side image checks, batched uploads | AGPL | WebGL only | **Idea only** | Batched upload with retries is a useful UX idea for Stage 3. Our viewer stays R3F + GLB. |
| `frontend/public/basis/*` | Basis Universal KTX2 transcoder | **Apache-2.0** (not AGPL) | No | **Possible, from upstream** | If we compress textures with KTX2, take it from the Basis Universal project directly, not from Tirtha. |
| `frontend/public/India/INDIA_STATES.geojson` | India state boundaries | **Unknown**: Tirtha's own notice says the source is unconfirmed | No | **No** | Licence not established. |
| `tirtha_bk/static/js/copyExifNoOrient.js` | EXIF copy helper | **Unknown upstream licence** (per Tirtha's notice) | No | **No** | Licence not established. |
| Docs (`DEPLOY.md`, `DEVELOP.md`, configs) | Deployment with gunicorn, nginx, systemd | AGPL | No | **No** | Linux-server specific. |

## 5. Ideas we will use (clean-room, credited)

1. Build external tool commands as **argument lists** with GPU flags set to 0, and confirm flags with `--help` first.
2. **Hard timeouts** and streamed logs for every reconstruction stage.
3. A **per-stage record** (`RunStage`) with command, exit code, duration and log for every run.
4. Image quality stored as **measurements**, with thresholds applied separately and shown in the report (matches A7 rule 3).
5. Image registration by COLMAP as the real test of whether a photo is usable.
6. Separate **light and heavy job kinds** so image analysis is never stuck behind a reconstruction.
7. A **run manifest** (parameters, tool versions, timings) for reproducible results in the paper.

## 6. Clean-room rules for this project

- Don't open Tirtha source files while writing the matching Sanskriti Vision module. Work from this report and from tool documentation (COLMAP, OpenMVS, OpenCV).
- Don't copy identifiers, comments or structure line by line.
- Credit Tirtha in `README.md` and the research paper as related work that inspired the design ideas above.
- If code ever does have to be copied, put it in a separate, clearly marked AGPL module with Tirtha's notices, and first agree with your guide on the licensing consequences in section 2. ⚠

## 7. Third-party tools we will call as separate programs

| Tool | Licence | Notes |
|---|---|---|
| COLMAP | BSD-3-Clause | CPU mode with `use_gpu=0`; dense stereo (`patch_match_stereo`) is not used because it needs CUDA |
| OpenMVS | AGPL-3.0 ⚠ | Run as a **separate executable** only, never linked or bundled. Calling a separate program normally doesn't put our code under its licence, but confirm this with your guide if you plan to ship OpenMVS binaries with the project |
| COLMAP `read_write_model.py` | BSD-3-Clause | Can be vendored with its notice kept, for reading poses |

## 8. Items to confirm with your guide/institution ⚠

1. Is releasing Sanskriti Vision under AGPL-3.0 acceptable, if code reuse ever becomes necessary?
2. Is calling OpenMVS (AGPL) as an external program acceptable for the demo and any public deployment?
3. How should Tirtha be cited in the paper? Suggested: the Web3D '23 paper plus the repository URLs and commit hashes above.

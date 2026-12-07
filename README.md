# Heritage AI

A web platform for Indian heritage monuments. It brings together photo-based 3D reconstruction (COLMAP + OpenMVS on CPU), image and model quality checks, an interactive 3D viewer with hotspots and guided tours, and source-backed learning content that an administrator must verify before learners see it as verified.

> Final-year B.E. project. **Honesty rule:** nothing in the app is faked. Statuses are real database states, AI output appears only when a provider is configured, and seed content is labelled *"Demonstration data — verify before official publication"*.

## 1. Feature status matrix
| Area | Status | Evidence |
|---|---|---|
| Accounts, roles, JWT | Working | backend tests, browser check |
| Monument catalogue, search, filters | Working | tests, browser check |
| Photo upload + validation | Working | tests (bad files, size, duplicates) |
| Photo quality analysis (blur, exposure, duplicates, EXIF, ORB groups) | Working | tests, real run on 11 photos |
| Collection review workflow | Working | tests, admin UI |
| Sparse reconstruction (COLMAP) | **Working, real** | Preview run: 11/11 images registered |
| Dense reconstruction / mesh (OpenMVS) | **Not verified** | DensifyPointCloud aborted in this build; app correctly fell back to a point cloud |
| GLB conversion, mesh quality report | Working with mocks / imported meshes | tests (trimesh) |
| Photo coverage report | Working, real | from COLMAP poses |
| Model comparison | Working (relative only) | tests; limitations shown in UI |
| External / demo model import with provenance | Working | tests |
| 3D viewer (GLB/PLY, hotspots, tours, wireframe, lighting, fullscreen) | Working | browser check renders a real point cloud |
| AR | Depends on device | uses model-viewer; not tested on a phone |
| Approximate measurement | Working when calibrated | tests |
| Source fetching | Working (robots.txt, throttle) | tests; Wikipedia/UNESCO were blocked from the dev container |
| AI drafting / Q&A / quiz / translation | Working **with a configured provider only** | tests use a stub provider; no real provider was called |
| Learning dashboard, achievements, PDFs | Working | tests |
| Contributions + moderation | Working | tests, admin UI |
| Hindi / Marathi UI | Partial | marked as incomplete in the UI |

## 2. Screens
Public: Home, Explore, Monument detail (verified sections, sources, Q&A, quiz), Viewer, About. Learner: Dashboard, Contribute. Admin: Dashboard, Monuments, Photo collections, Reconstructions (stages and logs), 3D models (quality, coverage, compare, publish), Import model, AI content verification, Hotspot editor (click to place, tour, scale), Quiz approval, Contribution moderation, System check, Users.

## 3. Architecture
Django + DRF API, a DB-backed job queue with `run_worker` (Celery optional), and a React + Vite SPA. See `docs/ARCHITECTURE.md`.

## 4. Repository layout
`backend/` (Django project `config`, apps under `apps/`, tests under `tests/`) · `frontend/` (React) · `docs/` · `tools/check_env.py`.

## 5. Requirements
Python 3.11+, Node 20+, and optionally COLMAP and OpenMVS for reconstruction (see `docs/VERSIONS.md`). Works with a CPU only.

## 6. Setup: backend
```bash
cd backend
python -m venv ../.venv && ../.venv/bin/pip install -r requirements.txt   # Windows: ..\.venv\Scripts\pip
cp ../.env.example ../.env    # then edit
python manage.py migrate
python manage.py seed_demo
python manage.py create_demo_admin   # reads DEMO_ADMIN_* from .env
python manage.py runserver
```

## 7. Setup: worker
```bash
python manage.py run_worker
```
This is needed for analysis, reconstruction, source fetching and AI drafting jobs.

## 8. Setup: frontend
```bash
cd frontend && npm ci && npm run dev    # http://localhost:5173, proxies /api to :8000
```

## 9. Configuration (.env)
All settings come from the environment. Never commit `.env`. The key ones are `DJANGO_SECRET_KEY`, `DEMO_ADMIN_*`, `COLMAP_PATH`, `OPENMVS_BIN_DIR`, and one AI provider: `ANTHROPIC_API_KEY` + `ANTHROPIC_MODEL`, or `OPENAI_COMPAT_*`. Model names are never hard-coded.

## 10. Reconstruction tools
Install COLMAP (CPU build) and OpenMVS, then open **Admin → System check**. Profiles: *preview* (sparse only), *standard* (dense + mesh), *high*. A resource check runs before each run. On Windows, consider the worker in WSL2 (`docs/RECON_WORKER.md`).

## 11. Golden path (demo script)
1. Log in as the demo admin.
2. Photo collections: create a collection, upload photos, run the analysis, submit, approve.
3. Start a run in the *preview* profile and watch the stages update. Open the model version.
4. Hotspot editor: click the model to place a hotspot, fill it in, publish. Then create a tour.
5. Publish the model, then open it in the viewer.
6. AI content: add sources and draft sections (needs a provider), or write sections by hand. Verify and publish.
7. As a student: read sections, ask a question, take a quiz, download the passport PDF.

## 12. Real results
See `docs/RECONSTRUCTION_RESULTS.md`. Sparse reconstruction works; meshing was not verified because the OpenMVS build crashed.

## 13. AI and sources
Answers use only verified, published sections, retrieved with BM25 plus a content-word overlap gate, and must cite them. With no match, the app says the information is unavailable. Uncited claims are dropped from drafts, and drafts are never auto-verified.

## 14. Testing
```bash
cd backend && ../.venv/bin/python -m pytest      # 74 tests
cd frontend && npm test                          # 5 smoke tests
```
Tests marked MOCK simulate COLMAP output. One test runs the real COLMAP binary when it is installed.

## 15. Security
- Role-based permissions on every endpoint (checked: anonymous → 401, student → 403 on staff endpoints).
- The admin role cannot be chosen at sign-up.
- Uploads are checked by extension, Pillow decode and size, with a pixel-bomb guard and random file names.
- JWT access and refresh tokens; CORS comes from env.
- No secrets in git.

## 16. Accessibility
Keyboard-reachable controls, ARIA labels on the 3D markers and toolbar, `prefers-reduced-motion` respected, and live regions for status.

## 17. Languages
English is complete. Hindi and Marathi UI strings are partial. Machine-translated content is labelled and stays *uncertain* until verified.

## 18. Known limitations
- The OpenMVS densify crash in this build.
- Seed facts are minimal and unverified, because the source sites were unreachable from the dev container.
- The sample gateway GLB mentioned in the brief was not in the repository.
- No real AI provider was exercised.
- AR is untested on a phone.

## 19. Documents
`docs/ARCHITECTURE.md`, `AUDIT.md`, `TIRTHA_REUSE_REPORT.md`, `RECONSTRUCTION_RESULTS.md`, `RECON_WORKER.md`, `VERSIONS.md`, `VIVA.md`, `RESEARCH_CONTRIBUTION.md`, `PROJECT_STATE.md`.

## 20. Licence and credits
Code written for this project. No Tirtha code was copied (see `TIRTHA_REUSE_REPORT.md`). COLMAP (BSD) and OpenMVS (AGPL) are run as separate programs. Test photos © their owners and are not included.

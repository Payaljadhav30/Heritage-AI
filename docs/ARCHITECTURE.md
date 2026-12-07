# Heritage AI — Architecture

> **Status:** Draft, written in Stage 0 from the master prompt. The existing code (Django backend and React viewer on the developer's laptop) has **not** been audited yet, because it is not in the repository. After `docs/AUDIT.md` is written, this document must be updated so existing models, routes and APIs are reused, not replaced.

## 1. Goals and constraints

- One platform that combines photo-based 3D reconstruction, image and model quality checks, and source-backed architectural learning.
- Runs on a Windows 10/11 laptop with a CPU only (no CUDA), about 8 GB RAM and 4 cores. The real figures come from `docs/env_report.md`.
- Nothing is faked. Every status in the UI is a real database state, AI output only appears when a provider is configured, and reconstruction only runs when COLMAP/OpenMVS are actually installed.
- SQLite now, with nothing SQLite-specific so PostgreSQL can be used later.

## 2. System overview

```mermaid
flowchart LR
  subgraph Browser
    FE[React + Vite SPA<br/>R3F viewer, TanStack Query]
  end
  subgraph Windows laptop
    API[Django + DRF API<br/>JWT auth, role permissions]
    DB[(SQLite / PostgreSQL)]
    MEDIA[(Media storage<br/>originals, processing copies, models)]
    WORKER[run_worker<br/>DB-backed job queue]
  end
  subgraph Optional
    RECON[WSL2 / Docker Ubuntu<br/>COLMAP + OpenMVS worker]
    REDIS[(Redis + Celery)]
    LLM[LLM provider API<br/>Anthropic / OpenAI-compatible]
    WEB[Source sites<br/>UNESCO, ASI, Wikidata, Wikipedia]
  end
  FE -- HTTPS JSON / JWT --> API
  API --> DB
  API --> MEDIA
  WORKER --> DB
  WORKER --> MEDIA
  WORKER -. subprocess .-> RECON
  WORKER -. optional .-> REDIS
  WORKER -. if API key set .-> LLM
  WORKER -. rate-limited fetch .-> WEB
```

Long-running work (image analysis, reconstruction, mesh reports, source retrieval, AI drafts) always runs in the worker, never during a web request.

## 3. Django apps

| App | Owns |
|---|---|
| `accounts` | `User` with a `role` field; registration, JWT login and refresh, role permission classes, `create_demo_admin` command |
| `monuments` | Monument, category, location, period, publish state, openly licensed images |
| `collections` | PhotoCollection, Photo (original plus processing copy), approval workflow |
| `imaging` | Per-photo analysis results, duplicate groups, collection report, feature-match groups |
| `reconstruction` | ReconstructionRun, stage records, parameters, logs, tool detection, backend interface |
| `models3d` | ModelVersion (local or external), provenance, file assets, GLB conversion |
| `quality` | Mesh quality report (Trimesh), coverage report from camera poses |
| `heritage` | ContentSection, Claim, Source, SourcePassage, verification, translations |
| `hotspots` | Hotspot (extends the existing model), guided tours, scale calibration |
| `contributions` | Visitor photo submissions, consent, moderation history |
| `learning` | Favourites, progress, achievements, study reports, Q&A |
| `quizzes` | Question, approval, Attempt, scores |
| `reports` | PDF exports (study report, Heritage Passport) |
| `jobs` (core) | Job table, worker command, Celery adapter |

## 4. Roles and permissions

There is one `User` model with `role` set to one of `student`, `teacher`, `researcher`, `contributor` or `admin`. Visitors are anonymous users.

| Capability | Visitor | Student | Teacher | Researcher | Contributor | Admin |
|---|---|---|---|---|---|---|
| Browse published monuments, models, hotspots, content | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Q&A over verified content | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Favourites, quizzes, progress, study reports | | ✓ | ✓ | | | ✓ |
| Teaching resources and class quiz reports | | | ✓ | | | ✓ |
| Public technical quality reports and sources | | | | ✓ | | ✓ |
| Submit photo contributions (always moderated) | | ✓ | ✓ | | ✓ | ✓ |
| Manage everything (CRUD, reconstruction, verify, publish, users) | | | | | | ✓ |

Permissions are enforced by DRF permission classes (`IsAdminRole`, `IsStudentOrAbove`, `IsResearcherOrAdmin`, …), not only in the UI. Querysets for non-admins are filtered to `published` records.

## 5. Data model (ERD)

```mermaid
erDiagram
  User ||--o{ Favourite : has
  User ||--o{ QuizAttempt : makes
  User ||--o{ Progress : tracks
  User ||--o{ Contribution : submits

  Monument ||--o{ MonumentImage : shows
  Monument ||--o{ PhotoCollection : has
  Monument ||--o{ ModelVersion : has
  Monument ||--o{ ContentSection : has
  Monument ||--o{ Favourite : in

  PhotoCollection ||--o{ Photo : contains
  PhotoCollection ||--o| CollectionReport : summarised_by
  Photo ||--o| PhotoAnalysis : analysed_by
  PhotoCollection ||--o{ ReconstructionRun : input_to

  ReconstructionRun ||--o{ RunStage : has
  ReconstructionRun ||--o{ CameraPose : produces
  ReconstructionRun ||--o| ModelVersion : produces
  ModelVersion ||--o| QualityReport : has
  ModelVersion ||--o| CoverageReport : has
  ModelVersion ||--o{ Hotspot : annotates
  ModelVersion ||--o| ScaleCalibration : has
  Tour ||--o{ TourStop : orders
  TourStop }o--|| Hotspot : visits

  ContentSection ||--o{ Claim : contains
  Claim }o--o{ SourcePassage : cites
  Source ||--o{ SourcePassage : contains
  ContentSection ||--o{ Translation : has
  Hotspot }o--o{ Source : references

  ContentSection ||--o{ Question : basis_for
  Question ||--o{ QuizAttempt : answered_in

  Job }o--o| ReconstructionRun : runs
```

Key fields and states:

- **Monument:** `name, slug, category, state, district, period, summary, status (draft|published), is_demo_data`.
- **MonumentImage:** `file, source_url, creator, licence_name, licence_url`.
- **PhotoCollection.status:** `draft → photos_uploaded → under_review → approved | rejected`.
- **Photo:** `original (never modified), processing_copy, random filename, sha256, uploaded_by`.
- **PhotoAnalysis:** `width, height, blur_var, brightness, over_pct, under_pct, phash, exif (JSON), gps, label (good|acceptable|poor|possible_duplicate|needs_review), reasons (JSON), thresholds_used (JSON)`.
- **ReconstructionRun:** `profile (preview|standard|high), status (pending|processing|completed|failed|cancelled), result_kind (mesh|point_cloud_only|none), failure_reason, last_completed_stage, peak_memory_mb`.
- **RunStage:** `name, status, started_at, finished_at, seconds, command, log_path, exit_code`.
- **ModelVersion:** `origin (local|external|demo_sample), tool, tool_version, platform, created_on, glb_file, source_collection, notes, status`. `demo_sample` is always shown as "Demo sample model".
- **ContentSection:** `kind (historical_background, …, references), body, label (verified|source_backed|uncertain|unavailable), verified_by, verified_at, is_demo_data`. Only an admin action can set `verified`.
- **Job:** `kind, payload (JSON), status (queued|running|succeeded|failed|cancelled), attempts, max_attempts, locked_by, locked_at, timeout_s, error, log`.

JSON is stored with Django `JSONField`, which works on both SQLite and PostgreSQL. Migrations are additive only.

## 6. API (REST, `/api/`)

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register/`, `POST auth/token/`, `POST auth/token/refresh/`, `GET auth/me/` |
| Monuments | `GET/POST monuments/` (search, `category`, `state`, `period`, pagination), `GET/PATCH/DELETE monuments/{slug}/` |
| Collections | `GET/POST collections/`, `POST collections/{id}/photos/` (multipart), `DELETE photos/{id}/`, `POST collections/{id}/analyse/`, `GET collections/{id}/report/`, `POST collections/{id}/approve/`, `POST collections/{id}/reject/` |
| Reconstruction | `POST reconstructions/`, `GET reconstructions/{id}/`, `GET reconstructions/{id}/logs/`, `POST …/cancel/`, `POST …/retry/`, `POST …/resume/` |
| Models | `GET models/`, `POST models/import/`, `GET models/{id}/quality/`, `GET models/{id}/coverage/` |
| Hotspots | `GET/POST models/{id}/hotspots/`, `PATCH/DELETE hotspots/{id}/`, `GET/POST tours/` (existing hotspot endpoints kept for backward compatibility) |
| Heritage | `GET monuments/{slug}/content/`, `POST …/retrieve-sources/`, `POST …/draft/`, `PATCH sections/{id}/`, `POST sections/{id}/verify/`, `POST sections/{id}/publish/` |
| Q&A | `POST monuments/{slug}/ask/` (verified content only, with citations) |
| Quizzes | `GET quizzes/`, `POST questions/{id}/approve/`, `POST attempts/` |
| Learning | `GET/POST favourites/`, `GET progress/`, `GET dashboard/`, `GET reports/study.pdf` |
| Contributions | `POST contributions/`, `GET contributions/` (admin queue), `POST contributions/{id}/moderate/` |
| System | `GET system/tools/`, `GET system/ai-status/`, `GET jobs/{id}/` |
| Docs | `/api/schema/`, `/api/docs/` (drf-spectacular) |

## 7. Job flow

```mermaid
sequenceDiagram
  participant UI
  participant API
  participant DB
  participant W as run_worker
  UI->>API: POST collections/7/analyse/
  API->>DB: insert Job(kind=analyse_collection, status=queued)
  API-->>UI: 202 {job_id}
  loop poll every N s
    W->>DB: SELECT queued job, set locked_by/locked_at, status=running (in a transaction)
  end
  W->>W: service.analyse_collection(7)
  alt success
    W->>DB: status=succeeded, results saved
  else error / timeout
    W->>DB: attempts+1, status=queued or failed, error text
  end
  UI->>API: GET jobs/{id}/ (stage names + log, no fake %)
```

- `WORKER_MODE=db` (default): no Redis, works on native Windows.
- `WORKER_MODE=celery`: the same service functions run as Celery tasks (`--pool=solo` on Windows).
- Cancelling sets a flag. The worker checks it between stages and kills any running subprocess.
- A stale lock (worker died) is reclaimed after `timeout_s`.

## 8. Reconstruction pipeline

```mermaid
flowchart TD
  A[Approved collection] --> G{Resource guard<br/>RAM, disk, image count, tools}
  G -- fail --> F1[Failed: reason shown]
  G -- ok --> P[Prepare images<br/>resize to profile max side]
  P --> C1[COLMAP feature_extractor<br/>SiftExtraction.use_gpu=0]
  C1 --> C2[COLMAP matcher<br/>exhaustive ≤80 imgs else sequential/vocab_tree<br/>SiftMatching.use_gpu=0]
  C2 --> C3[COLMAP mapper → sparse model]
  C3 -- 0 or few registered --> F2[Failed: images not registered]
  C3 --> C4[COLMAP image_undistorter → OpenMVS format]
  C4 --> M1[InterfaceCOLMAP]
  M1 --> M2[DensifyPointCloud]
  M2 --> M3[ReconstructMesh]
  M3 --> M4[RefineMesh optional]
  M4 --> M5[TextureMesh]
  M5 --> X[Convert to GLB<br/>simplify + compress if tools exist]
  M2 -- mesh fails --> PC[Point cloud only — mesh generation failed]
  X --> R[ModelVersion + QualityReport + CoverageReport]
```

- `ReconstructionBackend` interface: `check_tools()`, `stages()`, `run_stage(run, stage)`, `cancel(run)`. The first implementation is `ColmapOpenMVSBackend`.
- Executable names and flags are confirmed with `--help` at tool-detection time. COLMAP `patch_match_stereo` is never used, because it needs CUDA.
- Each stage records the command, exit code, log file, wall-clock time and peak memory (via `psutil` where possible). Resume restarts from `last_completed_stage`.
- Profiles: **Preview** (about 1200 px), **Standard** (about 1600 px, default), **High** (blocked on low-RAM machines unless an admin overrides it, with a warning).
- **Windows hand-off:** if the binaries are not on Windows, an optional Ubuntu worker in WSL2 or Docker runs the same `run_worker` against a shared workspace folder and the same database. Setup steps go in `docs/RECON_WORKER.md` (Stage 4).
- External import (GLB/GLTF/OBJ/PLY) creates a `ModelVersion(origin=external)` with recorded provenance, shown as "Reconstructed externally with [tool]".

## 9. Heritage content and AI pipeline

```mermaid
flowchart LR
  S[Retrieve sources<br/>robots.txt, rate limit, cache] --> P[(SourcePassage)]
  P --> D{AI configured?}
  D -- no --> MAN[Admin writes manually<br/>UI shows AI disabled]
  D -- yes --> L[LLM drafts only from passages<br/>each claim cites passage ids]
  L --> C[Claims labelled source_backed / uncertain]
  MAN --> R[Admin review: side-by-side sources]
  C --> R
  R --> V[Admin sets Verified per section]
  V --> PUB[Published]
  PUB --> QA[Q&A: BM25 over verified sections<br/>answer with citations or say not found]
  PUB --> QZ[Quiz drafts → admin approval]
```

- A provider adapter selects Anthropic (default) or an OpenAI-compatible API. Model names and keys come only from environment variables.
- Retrieved web text and uploaded files are treated as data only, wrapped and delimited in prompts, never followed as instructions.
- Draft claims with no citation are dropped or marked `uncertain`. Code never sets `verified`.
- Translations are labelled "Machine-translated — awaiting administrator verification" until an admin verifies them.

## 10. Frontend structure

```
frontend/src/
  api/          axios client (JWT refresh interceptor), query hooks
  auth/         AuthProvider, ProtectedRoute, RoleRoute
  components/   design-system UI (Button, Card, Badge, Skeleton, Toast, Dialog, Pagination)
  features/
    monuments/  Explore, MonumentDetails
    viewer/     existing R3F viewer + hotspots (extended, not replaced)
    collections/ upload, analysis report
    reconstruction/ status, logs
    heritage/   content view, admin verification
    learning/   dashboard, quizzes, Q&A
    admin/      dashboard shell + admin pages
  i18n/         en, hi, mr (untranslated keys marked incomplete)
  pages/        Home, About, Login, Register, NotFound
```

Design system: ivory/cream background, dark brown and charcoal text, muted gold accents, serif headings and sans-serif body text, WCAG AA contrast, keyboard focus states, `prefers-reduced-motion` respected.

## 11. Folder layout

```
heritage-ai/
  backend/
    config/            settings (base/dev/test), urls, wsgi
    apps/<app>/        one folder per app in section 3
    services/          tool wrappers (colmap.py, openmvs.py, trimesh_report.py, llm/)
    tests/
  frontend/
  tools/check_env.py
  docker/recon-worker/ Dockerfile for the optional Ubuntu worker
  docs/                AUDIT, ARCHITECTURE, env_report, TIRTHA_REUSE_REPORT, …
  media/               (git-ignored) originals/, processing/, runs/, models/
  .env.example
  PROJECT_STATE.md
```

## 12. Security

- JWT access tokens are short-lived and refreshed with refresh tokens. CORS only allows the frontend origin from `.env`.
- Uploads are checked for extension, opened with Pillow to confirm they are real images, limited in size and count, given random filenames, and stored on paths built on the server. Originals are read-only after upload.
- Subprocesses are called with argument lists (no `shell=True`) and run inside a per-run workspace.
- No secrets in git. The demo admin is created from `.env` by a management command.
- A permissions-matrix test covers every endpoint and role (Stage 8).

## 13. Decisions and reasons

| Decision | Reason |
|---|---|
| DB-backed job queue by default | Works on native Windows without Redis or Docker; Celery stays optional |
| COLMAP for sparse reconstruction, OpenMVS for dense, mesh and texture | Both have CPU paths; COLMAP's dense stereo needs CUDA |
| No NeRF or Gaussian Splatting | They need a GPU to train, which the target laptop doesn't have |
| BM25/TF-IDF retrieval | No embedding model or vector database needed; runs on the CPU |
| One `User` model with a role field | Simpler than separate tables, and permissions stay in one place |
| Additive migrations, extend existing models | Keeps the existing viewer and hotspots working |
| Quality reports are descriptive only | Without ground truth we can't make accuracy claims honestly |
| Tirtha code not copied by default | AGPL-3.0 obligations; prefer clean-room reimplementation (see `TIRTHA_REUSE_REPORT.md`) |

## 14. Open items

- Reconcile with the real existing code after `docs/AUDIT.md`.
- Confirm RAM, cores and installed tools from `docs/env_report.md` and adjust the profile limits.
- Pinned versions plan (Stage 0, step 4) still to be written after checking compatibility.

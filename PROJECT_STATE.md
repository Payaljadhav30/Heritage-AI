# PROJECT_STATE

## Current stage
Stage 0 — Audit, environment, architecture (in progress, blocked in part)

## Status of Stage 0 deliverables
| File | Status |
|---|---|
| .gitignore | Done |
| .env.example | Done |
| PROJECT_STATE.md | Done (this file) |
| docs/AUDIT.md | **Blocked** — existing project code (backend/frontend on the student's Windows laptop) is not in the GitHub repo yet |
| docs/env_report.md / tools/check_env.py | **Not done** — must run on the Windows laptop; running it in the cloud session would report the wrong machine |
| docs/TIRTHA_REUSE_REPORT.md | Done — recommendation: copy no Tirtha code, clean-room ideas only |
| docs/ARCHITECTURE.md | Draft done — must be reconciled with existing code after audit |

## Decisions
- One `User` model with a `role` field (visitor/student/teacher/researcher/admin/contributor) — per master prompt A4.
- `WORKER_MODE=db` default; Celery optional.
- AI model names and keys only from environment variables.

## Known issues
- GitHub repo `payaljadhav30/heritage-ai` had no commits before this session; existing code must be pushed before audit.

## Next steps
1. Push the existing project from the laptop to GitHub (exclude .env, db.sqlite3, node_modules, venv, media).
2. Write docs/AUDIT.md from the real code.
3. Run tools/check_env.py on the laptop.
4. Tirtha reuse report and architecture doc.

## Tests executed
None yet.

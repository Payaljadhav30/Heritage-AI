# PROJECT_STATE

## Current stage
Stage 8 done: all stages implemented, tested in the dev container, documented.

## Done
- Stage 0: prompt, env check script, audit (repo was empty), Tirtha reuse report (no code copied), architecture.
- Stage 1: Django foundation, roles, JWT, monuments, DB job queue, seed data, demo admin from env.
- Stage 2: React frontend (public, learner, admin), i18n (en complete; hi/mr partial).
- Stage 3: photo upload validation and OpenCV quality analysis, review workflow.
- Stage 4: COLMAP + OpenMVS CPU pipeline with profiles, resource guard, cancel, retry/resume, logs.
- Stage 5: GLB conversion, quality, coverage, comparison, import with provenance, publish.
- Stage 6: hotspots, tours, scale calibration; sources, source-backed AI drafting, verification, Q&A, translation.
- Stage 7: quizzes with approval, learning dashboard, achievements, PDFs, contributions with moderation.
- Stage 8: full test runs, browser golden path, permissions probe, secrets scan, docs.

## Tests executed (this session, 2026-12-07)
- Backend: `pytest`: **74 passed**.
- Frontend: `vitest`: **5 passed**; `npm run build`: OK.
- Browser (Playwright, Chromium), against live servers: home, explore, protected redirect, login, all 13 admin pages, viewer (real point cloud), hotspot editor, dashboard, contribute. All passed, with 0 console errors after fixes.
- Real reconstruction: preview OK; standard fell back to a point cloud (OpenMVS densify abort). See docs/RECONSTRUCTION_RESULTS.md.

## Known issues
- OpenMVS v2.3.0 dev build aborts in DensifyPointCloud (`buffer overflow detected`). Meshing is unverified.
- Seed monument facts are minimal and unverified; Wikipedia and UNESCO were unreachable from the dev container.
- The sample gateway GLB from the brief is not in the repo; import it via Admin → Import model as `demo_sample` with attribution.
- The student's laptop code was never pushed; this repo is a fresh build.
- No real AI provider was called (stub in tests).
- The model-viewer chunk is about 1.1 MB; it is lazy-loaded only when AR is opened.

## Next steps
1. Run `tools/check_env.py` on the Windows laptop and commit docs/env_report.md.
2. Install COLMAP/OpenMVS on the laptop (or WSL2) and repeat a standard run.
3. Configure an AI provider in .env, draft and verify content for the 5 seed monuments.
4. Record a demo video of the golden path.

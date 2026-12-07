# AUDIT — existing project

**Date:** 2026-12-07

## What was inspected

The GitHub repository `payaljadhav30/heritage-ai`, which this session builds on. **It had no commits before this session.** The existing project described in the master prompt (Django backend, React viewer, sample gateway GLB, hotspots, admin hotspot editor) lives only on the developer's Windows laptop (`D:` drive) and **has never been pushed**. So none of that code could be inspected or run.

## Result

| Category | Items |
|---|---|
| Works (verified) | Nothing could be verified: no existing code in the repository |
| Partially works | Not determinable |
| Missing | Everything described in A3 (from the repository's point of view) |
| Must modify | Not determinable until the laptop code is pushed |
| Must add | Everything in Stages 1–8 |

## Decision taken (documented in PROJECT_STATE.md)

The student asked for all stages to be built without stopping. The application was therefore built **fresh in this repository**, following `docs/ARCHITECTURE.md`. To keep the features listed in A3:

- The interactive viewer (rotate/zoom/pan), clickable hotspots with an info panel, admin hotspot add/edit/delete, and model and hotspot APIs are all re-implemented here (Stages 1, 2 and 5).
- The **sample gateway GLB is not in the repository.** It must be imported through *Admin → Import external model* with origin **Demo sample model** and its attribution text. The UI then always labels it "Demo sample model".

## To do when the laptop code is pushed

1. Push it to a separate branch (for example `laptop-original`), not to `master`, so nothing is overwritten.
2. Compare it with this codebase. Any working model, hotspot data or style worth keeping should be ported with an **additive** migration (for example a data migration that copies old hotspot rows into `hotspots.Hotspot`).
3. Update this file with the real works / partial / missing table.

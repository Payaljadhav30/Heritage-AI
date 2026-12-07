# Versions used and verified

| Component | Version | Notes |
|---|---|---|
| Python | 3.11.18 | backend venv |
| Django / DRF | 5.2.20 / 3.18.3 | full list pinned in `backend/requirements.txt` and `requirements.lock.txt` |
| Node / npm | 22.23.5 / 10.9.9 | |
| React / Vite / Tailwind | 19.3.1 / 8.4.1 / 4.3.5 | exact pins in `frontend/package.json` |
| three | 0.183.2 | pinned because `@google/model-viewer` 4.4.0 requires `^0.183` |
| @react-three/fiber / drei | 9.8.2 / 10.7.9 | |
| COLMAP | 3.9.1 (no CUDA) | Ubuntu package in the dev container |
| OpenMVS | v2.3.0 | built from source; DensifyPointCloud aborts in this build, see RECONSTRUCTION_RESULTS.md |

The tool versions for each run are also recorded on `ReconstructionRun.tool_versions` and shown on the run page.

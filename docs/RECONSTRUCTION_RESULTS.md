# Real reconstruction results

These are real runs through the application's own API and job worker (no mocks), in the cloud dev container. They are **not** benchmarks of the student's Windows laptop.

## Machine and tools
- Linux container, CPU only (no CUDA).
- COLMAP 3.9.1 (Ubuntu package, built without CUDA), run with `use_gpu=0`.
- OpenMVS v2.3.0, built from source with libboost-all-dev and nlohmann-json3-dev.

## Dataset
Sceaux Castle, 11 JPEG photos, from the openMVG sample datasets on GitHub. The photos are © Pierre Moulon and are **not** committed to this repository.

Photo analysis took 3.9 s: 4 good, 5 acceptable, 2 poor, all with EXIF and none with GPS. The analysis verdict was "insufficient", because 11 photos is below the configured minimum. The admin approved the collection anyway to test the pipeline.

## Run 1: Preview profile (sparse only)
| Measure | Result |
|---|---|
| Registered images | 11 / 11 |
| Sparse points | 5,365 |
| Total time | 32.4 s |
| Peak memory | 1,315.6 MB |
| Stage times | feature extraction 8.1 s, matching 9.1 s, mapping 14.6 s |
| Output | Coloured point cloud (PLY), shown in the viewer |

## Run 2: Standard profile (dense + mesh)
| Stage | Status | Time |
|---|---|---|
| feature_extraction | completed | 11.1 s (peak 2,290 MB) |
| feature_matching | completed | 14.6 s |
| sparse_mapping | completed | 19.1 s (11/11 registered, 7,979 points) |
| undistort | completed | 2.5 s |
| openmvs_interface | completed | 0.6 s |
| densify (DensifyPointCloud) | **failed** | 7.1 s, exit code -6 |
| reconstruct / refine / texture mesh | skipped | |
| convert_glb | completed | point-cloud ModelVersion created |

**Honest result:** the run ended as **"Point cloud only — mesh generation failed"**. That status, the failed stage and its log are all shown in the admin UI (screenshot taken in Stage 8). DensifyPointCloud aborted with `*** buffer overflow detected ***: terminated`. This is a glibc `_FORTIFY_SOURCE` abort inside this particular OpenMVS build, not a problem with the app. **No mesh was produced in this environment, so meshing and texturing have not been verified end to end.**

What to try on the laptop or worker:
1. Use an official OpenMVS release binary, or rebuild with `-D_FORTIFY_SOURCE=0` / `-DCMAKE_BUILD_TYPE=Release`.
2. Run `DensifyPointCloud scene.mvs --resolution-level 2` by hand in the run workspace to confirm.
3. Press **Retry** in the admin UI. The run resumes from the last completed stage.

## Coverage report (from the run 2 camera poses)
9 of 12 compass sectors have no registered photos, and all photos were taken from nearly one height. This matches the dataset, which shows a single façade.

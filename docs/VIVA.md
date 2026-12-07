# Viva preparation: likely questions and honest answers

**Q1. What does Sanskriti Vision do that a normal 3D gallery does not?**
It links three things: (1) a photo → 3D pipeline with quality gates, (2) measurable model quality and coverage reports, and (3) learning content where every published fact is tied to a source and verified by a human.

**Q2. How does reconstruction work?**
COLMAP extracts SIFT features, matches them, and runs incremental structure-from-motion to get camera poses and a sparse cloud. OpenMVS then densifies, meshes, refines and textures. We convert the result to GLB and simplify it for the web.

**Q3. Why CPU only?**
The target laptop has no CUDA GPU. We use COLMAP with `use_gpu=0` and profiles that limit image size, and a resource check runs before each run.

**Q4. Did dense reconstruction work?**
Sparse reconstruction worked on real photos (11/11 registered). In our dev build, OpenMVS DensifyPointCloud aborted with a buffer-overflow check. The app recorded the failure and fell back to a point-cloud model, and the admin can retry from that stage. We do not claim meshing was verified.

**Q5. How do you judge photo quality?**
- Variance of the Laplacian for blur.
- The grey-level histogram for over- and under-exposure.
- Perceptual hash (pHash) for near-duplicates.
- ORB feature matching to group overlapping photos.

The thresholds are configurable heuristics, and the UI says so.

**Q6. What is the coverage report?**
We place the COLMAP camera centres around the model's centre and count cameras in 12 compass sectors plus elevation bands. Empty sectors tell the photographer where to shoot next.

**Q7. How do you stop the AI from making things up?**
- Drafting uses only passages from stored sources.
- Every claim must cite a passage or it is dropped.
- Drafts are labelled source-backed or uncertain, never verified. Only an admin can verify, and any edit removes the verification.
- Q&A searches only verified sections, refuses when the overlap is too low, and cites its sections.

**Q8. Why not use RAG with embeddings?**
The corpus per monument is small. BM25 plus a content-word overlap gate is transparent, fast on a CPU, and needs no extra model.

**Q9. How is the job system built?**
It is a database table. A worker claims the next job with a conditional UPDATE, so jobs are never double-claimed. Attempts are counted when a job is claimed, stale locks are reclaimed, and jobs can be cancelled. Celery is optional.

**Q10. How are permissions enforced?**
DRF permission classes per role. The admin role can't be self-registered, and draft models and sections are invisible to the public. We probed the matrix against the live API.

**Q11. What did you reuse from Tirtha?**
No code, because both repositories are AGPL. We studied the ideas (COLMAP-based pipeline, staged processing) and reimplemented them ourselves.

**Q12. What are the limitations?**
- Meshing is not verified in our build.
- Seed facts are minimal and unverified.
- Comparison is relative only, with no registration step.
- Measurements are approximate and depend on manual calibration.
- AR is untested on a phone.
- The Hindi and Marathi UI is partial.

**Q13. Future work?**
GPU or cloud workers, Gaussian-splat preview, ICP registration for change detection, and an institutional review workflow.

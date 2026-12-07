# Research contribution (summary)

1. **Quality-gated photogrammetry for heritage on commodity CPUs.** Pre-reconstruction photo screening (blur, exposure, near-duplicates, ORB overlap groups) is combined with post-reconstruction coverage analysis from camera poses. This turns "the model looks bad" into concrete advice on what to re-shoot.
2. **Honest failure semantics.** Each stage records its command, exit code, log and peak memory. A failed dense stage degrades to a usable point cloud instead of failing the whole run, and the UI reports exactly that (demonstrated on a real run).
3. **Verification-first educational content.** AI drafting is restricted to stored source passages with claim-level citations. A human verification gate is enforced in the data model, and Q&A refuses to answer outside verified content.
4. **Provenance for every 3D asset.** Local reconstructions, external imports and demo samples are separated in the data model and always labelled in the viewer.

Evaluation done so far: real sparse reconstruction on a public 11-image dataset, and 74 automated backend tests plus browser checks. Not yet done: a multi-monument field study, a user study with students, and meshing benchmarks on the target laptop.

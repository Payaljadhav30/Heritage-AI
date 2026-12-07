export default function About() {
  return (
    <div className="prose mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-5xl">About Sanskriti Vision</h1>
      <p className="mt-4 text-lg">
        Sanskriti Vision brings together three things in one platform: 3D reconstruction of monuments from photographs, technical quality
        checks on those photographs and models, and source-backed learning about architectural elements. It is built for students,
        researchers and heritage organisations.
      </p>
      <h2 className="mt-8 text-3xl">How it works</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6">
        <li>An administrator uploads a photo collection. OpenCV checks sharpness, exposure, duplicates and EXIF, and explains every label in plain language.</li>
        <li>An approved collection is reconstructed on the CPU with COLMAP (sparse) and OpenMVS (dense, mesh and texture) when those tools are installed. Every stage is logged and timed.</li>
        <li>The resulting model gets a descriptive quality report (no accuracy claims) and a capture-coverage report from the camera positions.</li>
        <li>Administrators place hotspots on architectural elements and write or AI-draft content from retrieved sources. Nothing is shown as verified until an administrator verifies it.</li>
      </ol>
      <h2 className="mt-8 text-3xl">What we do not claim</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>No single technology here is novel. The contribution is the integration and its use in education.</li>
        <li>Quality reports are statistics of the file, not measures of accuracy.</li>
        <li>Seed and AI-drafted content is labelled until an administrator verifies it against its sources.</li>
        <li>Externally made models always show which tool made them, and demo samples are always labelled as such.</li>
      </ul>
      <h2 className="mt-8 text-3xl">Acknowledgements</h2>
      <p className="mt-3">
        Design ideas were informed by Project Tirtha (SMLab, NISER; Shivottam &amp; Mishra, Web3D '23). No Tirtha code is used.
        Reconstruction uses COLMAP (BSD-3-Clause) and OpenMVS (AGPL-3.0), run as separate programs.
      </p>
    </div>
  );
}

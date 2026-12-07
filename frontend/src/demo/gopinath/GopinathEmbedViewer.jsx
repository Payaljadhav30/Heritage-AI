import { useEffect, useRef, useState } from "react";
import { ExternalLink, Maximize2, Minimize2 } from "lucide-react";
import { TIRTHA_EMBED_URL, TIRTHA_MODEL_PAGE } from "./config";

const SLOW_MS = 25000;

// Shows Project Tirtha's official, unmodified embed viewer (Gaussian Splatting) in an iframe.
export default function GopinathEmbedViewer() {
  const wrap = useRef(null);
  const [state, setState] = useState("loading"); // loading | loaded | slow
  const [full, setFull] = useState(false);
  const canFull = typeof document !== "undefined" && !!document.fullscreenEnabled;

  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s === "loading" ? "slow" : s)), SLOW_MS);
    const onFs = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => { clearTimeout(t); document.removeEventListener("fullscreenchange", onFs); };
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.current?.requestFullscreen?.().catch(() => {});
  };

  return (
    <div ref={wrap} className="relative h-[70vh] min-h-[380px] w-full overflow-hidden rounded-xl border border-parchment bg-[#101010]">
      <iframe
        title="Gopinath Temple — Project Tirtha 3D model"
        src={TIRTHA_EMBED_URL}
        className="h-full w-full border-0"
        allow="xr-spatial-tracking; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setState("loaded")}
      />
      {state !== "loaded" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#101010]/90 p-6 text-center text-ivory" role="status">
          {state === "loading" ? (
            <><span className="h-10 w-10 animate-spin rounded-full border-4 border-ivory/30 border-t-gold" aria-hidden="true" /><p>Loading the 3D model…</p></>
          ) : (
            <>
              <p className="max-w-md">The 3D viewer is taking longer than expected or could not load (network, browser or embed restrictions).</p>
              <a href={TIRTHA_MODEL_PAGE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md bg-gold px-4 py-2 text-sm text-ivory hover:bg-gold-dark">Open 3D Model on Project Tirtha <ExternalLink size={14} aria-hidden="true" /></a>
            </>
          )}
        </div>
      )}
      {canFull && (
        <button type="button" onClick={toggleFull} aria-label={full ? "Exit fullscreen" : "Fullscreen"} className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-md bg-black/60 px-3 py-1.5 text-xs text-white hover:bg-black/80">
          {full ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />} {full ? "Exit" : "Fullscreen"}
        </button>
      )}
    </div>
  );
}

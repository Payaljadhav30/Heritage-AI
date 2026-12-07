import { Link } from "react-router-dom";
import { Box, MousePointer2 } from "lucide-react";
import { Badge } from "../../components/ui";
import GopinathEmbedViewer from "./GopinathEmbedViewer";
import { TIRTHA_LICENCE, TIRTHA_MODEL_PAGE } from "./config";

const FACTS = [
  ["Period", "13th century"],
  ["Architectural style", "Kalinga architecture"],
  ["Material", "Baulamala sandstone"],
  ["Dedication", "Lord Vishnu, worshipped as Gopinath"],
];

// TEMPORARY demo page. No login, no API calls, no database records.
export default function GopinathDemoPage() {
  const toViewer = () => document.getElementById("gopinath-viewer")?.scrollIntoView({ behavior: "smooth" });
  return (
    <>
      <section className="border-b border-parchment bg-gradient-to-b from-cream to-ivory">
        <div className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          <Badge tone="info"><Box size={12} aria-hidden="true" /> 3D Demo Experience</Badge>
          <h1 className="mt-4 text-4xl font-semibold leading-tight md:text-6xl">Gopinath Temple</h1>
          <p className="mt-2 text-lg text-muted">Kakudia, Khordha, Odisha, India</p>
          <p className="mt-5 max-w-2xl text-lg text-muted">A 13th-century temple in the Kalinga style, dedicated to Lord Vishnu as Gopinath. Explore it below through an interactive 3D heritage reconstruction.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={toViewer} className="rounded-md bg-brown px-5 py-3 text-ivory hover:bg-brown-soft">Explore 3D Model</button>
            <Link to="/" className="rounded-md border border-brown px-5 py-3 text-brown hover:bg-cream">Back to home</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4" aria-label="About the temple">
        {FACTS.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-parchment bg-white/60 p-5">
            <h2 className="text-sm uppercase tracking-wide text-muted">{k}</h2>
            <p className="mt-2 text-xl">{v}</p>
          </div>
        ))}
      </section>

      <section id="gopinath-viewer" className="mx-auto max-w-6xl scroll-mt-6 px-4 pb-16" aria-label="3D model viewer">
        <h2 className="mb-2 text-3xl">3D model</h2>
        <p className="mb-4 flex items-center gap-2 text-sm text-muted"><MousePointer2 size={14} aria-hidden="true" /> Drag to rotate · scroll or pinch to zoom · use Fullscreen for a closer look.</p>
        <GopinathEmbedViewer />
        <p className="mt-2 text-xs text-muted" data-testid="gopinath-credit">
          {/* 3D model <a href={TIRTHA_MODEL_PAGE} target="_blank" rel="noopener noreferrer" className="underline hover:text-gold-dark">Project Tirtha</a> (<a href={TIRTHA_LICENCE.url} target="_blank" rel="noopener noreferrer" className="underline">{TIRTHA_LICENCE.name}</a>) */}
        </p>
      </section>
    </>
  );
}

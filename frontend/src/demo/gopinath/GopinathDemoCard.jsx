import { Link } from "react-router-dom";
import { Box, Landmark } from "lucide-react";
import { Badge } from "../../components/ui";
import { GOPINATH_DEMO_PATH } from "./config";

// TEMPORARY demo card — mirrors MonumentCard styling. Whole card is one link.
export default function GopinathDemoCard() {
  return (
    <Link to={GOPINATH_DEMO_PATH} data-testid="gopinath-demo-card" className="group flex flex-col overflow-hidden rounded-xl border border-parchment bg-white/70 shadow-sm transition hover:shadow-md">
      <div className="flex h-44 items-center justify-center bg-cream">
        <div className="text-center text-muted"><Landmark className="mx-auto text-sand" size={40} aria-hidden="true" /><span className="text-xs">Interactive 3D reconstruction</span></div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-2xl group-hover:text-gold-dark">Gopinath Temple</h3>
        <p className="text-sm text-muted">Odisha, India</p>
        <p className="mt-2 text-sm text-muted">Explore a 13th-century Kalinga-style temple through a 3D heritage reconstruction.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>Temple</Badge>
          <Badge tone="info"><Box size={12} aria-hidden="true" /> 3D Demo</Badge>
        </div>
        <span className="mt-4 inline-flex w-fit items-center rounded-md bg-brown px-4 py-2 text-sm font-medium text-ivory group-hover:bg-brown-soft">View Demo Model</span>
      </div>
    </Link>
  );
}

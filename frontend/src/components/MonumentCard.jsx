import { Link } from "react-router-dom";
import { Box, Landmark } from "lucide-react";
import { Badge } from "./ui";

const CAT = { cave: "Rock-cut caves", temple: "Temple", fort: "Fort", palace: "Palace / fortification", monument: "Monument", other: "Other" };

export default function MonumentCard({ m }) {
  const img = m.primary_image;
  return (
    <Link to={`/monuments/${m.slug}`} className="group block overflow-hidden rounded-xl border border-parchment bg-white/70 shadow-sm transition hover:shadow-md">
      <div className="flex h-44 items-center justify-center bg-cream">
        {img ? (
          <img src={img.url} alt={img.caption || `Photograph of ${m.name}`} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="text-center text-muted"><Landmark className="mx-auto text-sand" size={40} aria-hidden="true" /><span className="text-xs">No openly licensed image yet</span></div>
        )}
      </div>
      <div className="p-4">
        <h3 className="text-2xl group-hover:text-gold-dark">{m.name}</h3>
        <p className="text-sm text-muted">{[m.district, m.state].filter(Boolean).join(", ")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{CAT[m.category] || m.category}</Badge>
          {m.unesco_year && <Badge tone="gold">UNESCO {m.unesco_year}</Badge>}
          {m.has_published_model && <Badge tone="info"><Box size={12} aria-hidden="true" /> 3D</Badge>}
          {m.is_demo_data && <Badge tone="warn">Demonstration data</Badge>}
        </div>
      </div>
    </Link>
  );
}

export { CAT };

import { Link } from "react-router-dom";
import { Box } from "lucide-react";
import { Badge } from "./ui";

const CAT = { cave: "Rock-cut caves", temple: "Temple", fort: "Fort", palace: "Palace / fortification", monument: "Monument", other: "Other" };

export default function MonumentCard({ m }) {
  const img = m.primary_image;
  return (
    <Link to={`/monuments/${m.slug}`} className="group block overflow-hidden rounded-2xl border border-parchment bg-white transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-24px_rgba(29,34,38,.45)]">
      <div className="flex aspect-[16/10] items-center justify-center overflow-hidden bg-cream">
        {img ? (
          <img src={img.url} alt={img.caption || `Photograph of ${m.name}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
        ) : (
          <div className="lattice relative flex h-full w-full items-center justify-center" title="No openly licensed image yet">
            <span className="font-serif text-7xl text-gold/80" aria-hidden="true">{m.name?.[0]}</span>
            <span className="absolute bottom-2 right-3 text-[11px] text-muted">No photo yet</span>
          </div>
        )}
      </div>
      <div className="p-5">
        <h3 className="text-2xl transition group-hover:text-gold-dark">{m.name}</h3>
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

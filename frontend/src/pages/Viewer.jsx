import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Expand, Grid3x3, Info, Ruler, Smartphone, Sun, X } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { Badge, Button, ErrorState, Notice, Skeleton, fmtBytes } from "../components/ui";
import ModelScene, { LIGHTING } from "../viewer/ModelScene";
import { AskBox, SourceList } from "./MonumentDetail";

function HotspotPanel({ h, slug, onClose }) {
  const rows = [
    ["Style", h.style], ["Description", h.description], ["Purpose", h.purpose],
    ["Historical importance", h.historical_importance], ["Cultural importance", h.cultural_importance],
    ["Relation to the monument", h.relation_to_monument],
  ];
  return (
    <aside className="flex h-full flex-col overflow-y-auto bg-ivory p-5" aria-label={`Details: ${h.title}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-gold-dark">{h.category}</p>
          <h2 className="text-3xl">{h.title}</h2>
        </div>
        <button onClick={onClose} aria-label="Close details" className="rounded p-1 hover:bg-cream"><X /></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {h.is_verified ? <Badge tone="ok">Verified by administrator</Badge> : <Badge tone="warn">Not yet verified</Badge>}
        {h.is_demo_data && <Badge tone="warn">Demonstration data</Badge>}
      </div>
      {h.image_url && <figure className="mt-3"><img src={h.image_url} alt={h.title} className="rounded-lg" /><figcaption className="text-xs text-muted">{h.image_credit}</figcaption></figure>}
      <dl className="mt-3 space-y-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="font-semibold text-brown">{k}</dt>
            <dd className="mt-0.5 leading-relaxed">{v?.trim() ? v : <span className="italic text-muted">Information currently unavailable.</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <h3 className="text-lg">References</h3>
        {h.sources?.length ? <SourceList sources={h.sources} /> : <p className="text-xs italic text-muted">No references attached.</p>}
      </div>
      <div className="mt-5 border-t border-parchment pt-4">
        <h3 className="mb-2 text-lg">Ask about this element</h3>
        <AskBox slug={slug} hotspot={h.id} />
      </div>
    </aside>
  );
}

function ARView({ url, onClose }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { import("@google/model-viewer").then(() => setReady(true)); }, []);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ivory" role="dialog" aria-label="AR view">
      <div className="flex items-center justify-between border-b border-parchment p-3">
        <p className="text-sm">Augmented reality works only on supported phones (ARCore / ARKit). Desktop shows a 3D preview.</p>
        <Button variant="ghost" onClick={onClose} aria-label="Close AR"><X /></Button>
      </div>
      {ready ? (
        <model-viewer src={url} ar ar-modes="webxr scene-viewer quick-look" camera-controls touch-action="pan-y"
          style={{ width: "100%", flex: 1 }} alt="3D model in augmented reality" />
      ) : <p className="p-6">Loading AR viewer…</p>}
    </div>
  );
}

export default function Viewer() {
  const { modelId } = useParams();
  const wrap = useRef(null);
  const [selected, setSelected] = useState(null);
  const [wireframe, setWireframe] = useState(false);
  const [lighting, setLighting] = useState("daylight");
  const [tourIdx, setTourIdx] = useState(-1);
  const [stats, setStats] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [ar, setAr] = useState(false);
  const [measure, setMeasure] = useState(null);
  const mv = useQuery({ queryKey: ["model", modelId], queryFn: () => api.get(`/models/${modelId}/`).then((r) => r.data) });
  const hs = useQuery({ queryKey: ["hotspots", modelId], queryFn: () => api.get("/hotspots/", { params: { model_version: modelId, page_size: 200 } }).then((r) => r.data.results) });
  const tours = useQuery({ queryKey: ["tours", modelId], queryFn: () => api.get("/tours/", { params: { model_version: modelId } }).then((r) => r.data.results) });
  const scale = useQuery({ queryKey: ["scale", modelId], queryFn: () => api.get("/scale/", { params: { model_version: modelId } }).then((r) => r.data.results[0] || null) });
  const quality = useQuery({ queryKey: ["quality", modelId], queryFn: () => api.get(`/models/${modelId}/quality/`).then((r) => r.data), enabled: showInfo });
  const onStats = useCallback((s) => setStats(s), []);

  const tour = tours.data?.[0];
  const stops = tour?.stops || [];
  const hotspots = hs.data || [];
  const focus = selected ? hotspots.find((h) => h.id === selected) : null;

  const goStop = (i) => {
    setTourIdx(i);
    const stop = stops[i];
    if (stop) setSelected(stop.hotspot);
  };

  const fullscreen = () => {
    const el = wrap.current;
    if (!document.fullscreenElement) el?.requestFullscreen?.(); else document.exitFullscreen?.();
  };

  const onPick = measure ? ({ point }) => {
    setMeasure((m) => {
      const pts = m.points.length >= 2 ? [point] : [...m.points, point];
      let dist = null;
      if (pts.length === 2 && scale.data) dist = Math.hypot(...pts[0].map((v, i) => v - pts[1][i])) * scale.data.metres_per_unit;
      return { points: pts, dist };
    });
  } : undefined;

  if (mv.isLoading) return <div className="p-6"><Skeleton className="h-[70vh]" /></div>;
  if (mv.isError) return <div className="mx-auto max-w-3xl p-10"><ErrorState error={mv.error?.response?.status === 404 ? "Model not found or not published." : errorMessage(mv.error)} /></div>;
  const m = mv.data;
  const isPLY = m.file_format === "ply";

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment bg-ivory px-4 py-2">
        <div className="min-w-0">
          <Link to={`/monuments/${m.monument_slug}`} className="text-sm text-muted underline">← {m.monument_name}</Link>
          <h1 className="truncate text-2xl">{m.label}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {m.origin === "demo_sample" && <Badge tone="warn">Demo sample model</Badge>}
          {isPLY && <Badge tone="info">{m.notes || "Point cloud"}</Badge>}
          <Button variant="ghost" onClick={() => setShowInfo((v) => !v)} aria-pressed={showInfo}><Info size={16} /> Info</Button>
          {!isPLY && <Button variant="ghost" onClick={() => setWireframe((w) => !w)} aria-pressed={wireframe}><Grid3x3 size={16} /> Wireframe</Button>}
          <label className="flex items-center gap-1 text-sm"><Sun size={16} aria-hidden="true" />
            <span className="sr-only">Lighting</span>
            <select value={lighting} onChange={(e) => setLighting(e.target.value)} className="rounded border border-sand bg-white px-1 py-1 text-sm">
              {Object.keys(LIGHTING).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          {scale.data ? (
            <Button variant="ghost" aria-pressed={!!measure} onClick={() => setMeasure(measure ? null : { points: [], dist: null })}><Ruler size={16} /> Measure</Button>
          ) : null}
          {!isPLY && <Button variant="ghost" onClick={() => setAr(true)}><Smartphone size={16} /> AR</Button>}
          <Button variant="ghost" onClick={fullscreen}><Expand size={16} /> Fullscreen</Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <div ref={wrap} className="relative min-h-[50vh] flex-1 bg-cream">
          <ModelScene url={m.display_url} format={m.file_format} hotspots={hotspots} selectedId={selected}
            onSelectHotspot={(h) => setSelected(h.id)} wireframe={wireframe} lighting={lighting} focus={focus}
            onStats={onStats} onPick={onPick} extraMarkers={measure?.points || []} fitKey={m.id} />
          <p className="pointer-events-none absolute bottom-2 left-2 rounded bg-ivory/80 px-2 py-1 text-xs text-muted">
            Drag to rotate · scroll or pinch to zoom · right-drag to pan · click a numbered marker
          </p>
          {measure && (
            <div className="absolute left-2 top-2 rounded bg-ivory/95 p-2 text-sm shadow" aria-live="polite">
              {measure.points.length < 2 ? `Click two points on the model (${measure.points.length}/2)` :
                <>≈ {measure.dist?.toFixed(2)} m <span className="text-xs text-muted">(approximate, from admin scale calibration)</span></>}
            </div>
          )}
          {stops.length > 0 && (
            <div className="absolute bottom-10 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ivory/95 px-3 py-1 shadow">
              <span className="text-sm font-medium">{tour.title}</span>
              <Button variant="ghost" aria-label="Previous stop" disabled={tourIdx <= 0} onClick={() => goStop(tourIdx - 1)}><ChevronLeft size={16} /></Button>
              <span className="text-xs">{tourIdx < 0 ? "Start" : `${tourIdx + 1}/${stops.length}`}</span>
              <Button variant="ghost" aria-label="Next stop" disabled={tourIdx >= stops.length - 1} onClick={() => goStop(tourIdx + 1)}><ChevronRight size={16} /></Button>
            </div>
          )}
        </div>
        {(focus || showInfo) && (
          <div className="max-h-[50vh] w-full border-l border-parchment md:max-h-none md:w-[400px]">
            {focus ? <HotspotPanel h={focus} slug={m.monument_slug} onClose={() => setSelected(null)} /> : (
              <aside className="h-full overflow-y-auto bg-ivory p-5" aria-label="Model information">
                <h2 className="text-2xl">Model information</h2>
                <Notice tone="info">{m.provenance_text}</Notice>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-muted">Format</dt><dd>{m.file_format?.toUpperCase()}</dd>
                  <dt className="text-muted">File size</dt><dd>{fmtBytes(m.file_size_bytes)}</dd>
                  {stats?.faces != null && <><dt className="text-muted">Faces (loaded)</dt><dd>{stats.faces.toLocaleString()}</dd></>}
                  {stats?.points != null && <><dt className="text-muted">Points (loaded)</dt><dd>{stats.points.toLocaleString()}</dd></>}
                  {m.tool && <><dt className="text-muted">Tool</dt><dd>{m.tool} {m.tool_version}</dd></>}
                  {m.platform && <><dt className="text-muted">Platform</dt><dd>{m.platform}</dd></>}
                  {m.produced_on && <><dt className="text-muted">Produced</dt><dd>{m.produced_on}</dd></>}
                </dl>
                {m.attribution && <p className="mt-3 text-xs text-muted">Attribution: {m.attribution}</p>}
                {stats?.faces > 500000 && <div className="mt-3"><Notice>Over 500k faces: may be slow on this device.</Notice></div>}
                {quality.data && (
                  <div className="mt-4">
                    <h3 className="text-lg">Quality report</h3>
                    <ul className="mt-1 list-disc pl-5 text-sm">{quality.data.findings.map((f) => <li key={f}>{f}</li>)}</ul>
                    <p className="mt-2 text-xs italic text-muted">{quality.data.limitations}</p>
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
      </div>
      {ar && <ARView url={m.display_url} onClose={() => setAr(false)} />}
    </div>
  );
}

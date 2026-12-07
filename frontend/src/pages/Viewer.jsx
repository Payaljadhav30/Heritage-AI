import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, Grid3x3, Info, Ruler, Smartphone, Sun, X } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { Badge, Button, ErrorState, Notice, Skeleton, fmtBytes } from "../components/ui";
import ModelScene, { LIGHTING } from "../viewer/ModelScene";
import { AskBox, SourceList } from "./MonumentDetail";

function ToolBtn({ active, children, ...props }) {
  return (
    <button type="button" aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition active:scale-[0.97] ${active ? "bg-panel text-on-panel" : "text-brown-soft hover:bg-white"}`}
      {...props}>{children}</button>
  );
}

function HotspotPanel({ h, slug, onClose }) {
  const rows = [
    ["Style", h.style], ["Description", h.description], ["Purpose", h.purpose],
    ["Historical importance", h.historical_importance], ["Cultural importance", h.cultural_importance],
    ["Relation to the monument", h.relation_to_monument],
  ];
  return (
    <aside className="flex h-full flex-col overflow-y-auto bg-ivory p-6" aria-label={`Details: ${h.title}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium capitalize text-gold-dark">{h.category}</p>
          <h2 className="text-3xl leading-tight">{h.title}</h2>
        </div>
        <button onClick={onClose} aria-label="Close details" className="rounded-full p-1.5 transition hover:bg-cream"><X size={20} /></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {h.is_verified ? <Badge tone="ok">Verified by administrator</Badge> : <Badge tone="warn">Not yet verified</Badge>}
        {h.is_demo_data && <Badge tone="warn">Demonstration data</Badge>}
      </div>
      {h.image_url && <figure className="mt-3"><img src={h.image_url} alt={h.title} className="rounded-xl" /><figcaption className="mt-1 text-xs text-muted">{h.image_credit}</figcaption></figure>}
      <dl className="mt-5 space-y-4 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="font-semibold text-brown">{k}</dt>
            <dd className="mt-1 leading-relaxed text-brown-soft">{v?.trim() ? v : <span className="italic text-muted">Information currently unavailable.</span>}</dd>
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
      ) : <p className="p-6">Loading AR viewer</p>}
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
    <div className="flex h-[calc(100dvh-64px)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-parchment bg-ivory px-4 py-3">
        <div className="min-w-0">
          <Link to={`/monuments/${m.monument_slug}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-gold-dark"><ArrowLeft size={14} aria-hidden="true" /> {m.monument_name}</Link>
          <h1 className="truncate text-2xl leading-tight">{m.label}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {m.origin === "demo_sample" && <Badge tone="warn">Demo sample model</Badge>}
          {isPLY && <Badge tone="info">{m.notes || "Point cloud"}</Badge>}
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-parchment bg-cream/70 p-1">
            <ToolBtn active={showInfo} onClick={() => setShowInfo((v) => !v)}><Info size={16} aria-hidden="true" /> Info</ToolBtn>
            {!isPLY && <ToolBtn active={wireframe} onClick={() => setWireframe((w) => !w)}><Grid3x3 size={16} aria-hidden="true" /> Wireframe</ToolBtn>}
            {scale.data ? (
              <ToolBtn active={!!measure} onClick={() => setMeasure(measure ? null : { points: [], dist: null })}><Ruler size={16} aria-hidden="true" /> Measure</ToolBtn>
            ) : null}
            <label className="flex items-center gap-1 rounded-full px-2 text-sm text-brown-soft"><Sun size={16} aria-hidden="true" />
              <span className="sr-only">Lighting</span>
              <select value={lighting} onChange={(e) => setLighting(e.target.value)} className="cursor-pointer bg-transparent py-1 text-sm capitalize focus:outline-none">
                {Object.keys(LIGHTING).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
          </div>
          {!isPLY && <Button variant="outline" className="py-2" onClick={() => setAr(true)}><Smartphone size={16} /> AR</Button>}
          <Button variant="ghost" className="py-2" onClick={fullscreen} aria-label="Fullscreen"><Expand size={16} /></Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <div ref={wrap} className="relative min-h-[50vh] flex-1 bg-[radial-gradient(ellipse_at_center,_var(--color-white)_0%,_var(--color-cream)_70%)]">
          <ModelScene url={m.display_url} format={m.file_format} hotspots={hotspots} selectedId={selected}
            onSelectHotspot={(h) => setSelected(h.id)} wireframe={wireframe} lighting={lighting} focus={focus}
            onStats={onStats} onPick={onPick} extraMarkers={measure?.points || []} fitKey={m.id} />
          <p className="pointer-events-none absolute bottom-3 left-3 hidden rounded-full bg-white/85 px-3 py-1.5 text-xs text-muted backdrop-blur md:block">
            Drag to rotate, scroll to zoom, right-drag to pan. Click a numbered marker to learn more.
          </p>
          {measure && (
            <div className="absolute left-3 top-3 rounded-xl border border-parchment bg-white/95 px-4 py-3 text-sm shadow-lg backdrop-blur" aria-live="polite">
              {measure.points.length < 2 ? `Click two points on the model (${measure.points.length}/2)` :
                <><span className="font-serif text-2xl text-brown">≈ {measure.dist?.toFixed(2)} m</span> <span className="text-xs text-muted">(approximate, from admin scale calibration)</span></>}
            </div>
          )}
          {stops.length > 0 && (
            <div className="absolute bottom-14 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-panel py-1 pl-5 pr-1 text-on-panel shadow-xl md:bottom-6">
              <span className="text-sm font-medium">{tour.title}</span>
              <button className="rounded-full p-2 transition hover:bg-on-panel/10 disabled:opacity-30" aria-label="Previous stop" disabled={tourIdx <= 0} onClick={() => goStop(tourIdx - 1)}><ChevronLeft size={16} /></button>
              <span className="min-w-10 text-center text-xs text-on-panel/70">{tourIdx < 0 ? "Start" : `${tourIdx + 1}/${stops.length}`}</span>
              <button className="rounded-full bg-gold p-2 transition hover:brightness-110 disabled:opacity-30" aria-label="Next stop" disabled={tourIdx >= stops.length - 1} onClick={() => goStop(tourIdx + 1)}><ChevronRight size={16} /></button>
            </div>
          )}
        </div>
        {(focus || showInfo) && (
          <div className="max-h-[50vh] w-full border-t border-parchment md:max-h-none md:w-[420px] md:border-t-0 md:border-l">
            {focus ? <HotspotPanel h={focus} slug={m.monument_slug} onClose={() => setSelected(null)} /> : (
              <aside className="h-full overflow-y-auto bg-ivory p-6" aria-label="Model information">
                <h2 className="mb-3 text-2xl">Model information</h2>
                <Notice tone="info">{m.provenance_text}</Notice>
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-parchment bg-white p-4 text-sm">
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

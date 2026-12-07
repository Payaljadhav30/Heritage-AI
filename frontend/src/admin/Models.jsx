import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { api, errorMessage } from "../api/client";
import { Badge, Button, Card, ConfirmDialog, Field, Notice, StatusBadge, fmtBytes, fmtDate, inputCls, useToast } from "../components/ui";
import { H1, Loadable, MonumentSelect, useAct, useList } from "./common";

const ORIGIN = { local: ["Local reconstruction", "ok"], external: ["External import", "info"], demo_sample: ["Demo sample model", "warn"] };

export function Models() {
  const [monument, setMonument] = useState("");
  const q = useList("models-admin", "/models/", { monument: monument || undefined });
  return (
    <>
      <H1 right={<div className="flex gap-2"><MonumentSelect value={monument} onChange={setMonument} /><Link to="/admin/import"><Button>Import</Button></Link></div>}>3D model versions</H1>
      <Loadable q={q}>{(rows) => rows.length ? (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th>Label</th><th>Monument</th><th>Origin</th><th>Kind</th><th>Size</th><th>Hotspots</th><th>Status</th></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.id} className="border-t border-parchment">
              <td className="py-2"><Link className="underline" to={`/admin/models/${m.id}`}>{m.label}</Link></td><td>{m.monument_name}</td>
              <td><Badge tone={ORIGIN[m.origin]?.[1]}>{ORIGIN[m.origin]?.[0]}</Badge></td><td>{m.kind}</td>
              <td>{fmtBytes(m.file_size_bytes)}</td><td>{m.hotspot_count}</td><td><StatusBadge status={m.status} /></td>
            </tr>))}</tbody>
        </table>
      ) : <p className="text-sm text-muted">No model versions yet. Run a reconstruction or import one.</p>}</Loadable>
    </>
  );
}

export function ImportModel() {
  const toast = useToast();
  const nav = useNavigate();
  const [monument, setMonument] = useState("");
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, watch } = useForm({ defaultValues: { origin: "external" } });
  const origin = watch("origin");
  const submit = async (v) => {
    const fd = new FormData();
    fd.append("file", v.file[0]);
    fd.append("monument", monument);
    ["origin", "label", "tool", "tool_version", "platform", "produced_on", "attribution", "notes"].forEach((k) => v[k] && fd.append(k, v[k]));
    setBusy(true);
    try {
      const r = await api.post("/models/import/", fd);
      toast("Model imported.");
      nav(`/admin/models/${r.data.id}`);
    } catch (e) { toast(errorMessage(e), "bad"); }
    setBusy(false);
  };
  return (
    <>
      <H1>Import an external 3D model</H1>
      <Notice tone="info">Provenance is mandatory. Imported models are always labelled as external or demo samples, never as Sanskriti Vision reconstructions.</Notice>
      <Card className="mt-3 p-4">
        <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2">
          <Field label="Monument"><MonumentSelect value={monument} onChange={setMonument} allowEmpty={false} /></Field>
          <Field label="File" hint="GLB, glTF, OBJ, PLY or STL"><input type="file" required accept=".glb,.gltf,.obj,.ply,.stl" {...register("file", { required: true })} /></Field>
          <Field label="Origin"><select className={inputCls} {...register("origin")}><option value="external">External reconstruction (e.g. RealityCapture, Meshroom on another machine)</option><option value="demo_sample">Demo sample (third-party, for demonstration)</option></select></Field>
          <Field label="Label"><input className={inputCls} {...register("label")} /></Field>
          <Field label={`Tool used${origin === "external" ? " (required)" : ""}`}><input className={inputCls} {...register("tool")} /></Field>
          <Field label="Tool version"><input className={inputCls} {...register("tool_version")} /></Field>
          <Field label="Platform / machine"><input className={inputCls} {...register("platform")} /></Field>
          <Field label="Produced on"><input type="date" className={inputCls} {...register("produced_on")} /></Field>
          <div className="sm:col-span-2"><Field label={`Attribution: creator and licence${origin === "demo_sample" ? " (required)" : ""}`}><input className={inputCls} {...register("attribution")} /></Field></div>
          <div className="sm:col-span-2"><Field label="Notes"><textarea rows={2} className={inputCls} {...register("notes")} /></Field></div>
          <div><Button type="submit" disabled={busy || !monument}>{busy ? "Uploading and converting" : "Import"}</Button></div>
        </form>
      </Card>
    </>
  );
}

function Quality({ id }) {
  const q = useQuery({ queryKey: ["quality", id], queryFn: () => api.get(`/models/${id}/quality/`).then((r) => r.data), retry: false });
  if (q.isLoading) return null;
  if (q.isError) return <p className="text-sm text-muted">{errorMessage(q.error)}</p>;
  return (
    <>
      <ul className="list-disc pl-5 text-sm">{q.data.findings.map((f) => <li key={f}>{f}</li>)}</ul>
      <details className="mt-2"><summary className="cursor-pointer text-sm">Raw metrics</summary><pre className="whitespace-pre-wrap bg-cream p-2 text-xs">{JSON.stringify(q.data.metrics, null, 2)}</pre></details>
      <p className="mt-1 text-xs italic text-muted">{q.data.limitations}</p>
    </>
  );
}

function Coverage({ id }) {
  const q = useQuery({ queryKey: ["coverage", id], queryFn: () => api.get(`/models/${id}/coverage/`).then((r) => r.data), retry: false });
  if (q.isLoading) return null;
  if (q.isError) return <p className="text-sm text-muted">{errorMessage(q.error)}</p>;
  const d = q.data;
  const max = Math.max(1, ...d.sectors.map((s) => s.cameras));
  return (
    <>
      <p className="text-sm">{d.camera_count} registered cameras.</p>
      <svg viewBox="-110 -110 220 220" className="mx-auto my-2 h-56 w-56" role="img" aria-label="Camera coverage by direction">
        {d.sectors.map((s) => {
          const a0 = (s.from_deg - 90) * Math.PI / 180, a1 = (s.to_deg - 90) * Math.PI / 180;
          const r = 20 + 80 * (s.cameras / max);
          const path = `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
          return <path key={s.from_deg} d={path} fill={s.cameras ? "var(--color-gold)" : "var(--color-bad)"} fillOpacity={s.cameras ? 0.75 : 0.25} stroke="var(--color-white)"><title>{`${s.from_deg}-${s.to_deg}°: ${s.cameras} cameras`}</title></path>;
        })}
      </svg>
      <p className="text-center text-xs text-muted">Red sectors have no registered photos.</p>
      <ul className="mt-2 list-disc pl-5 text-sm">{d.suggestions.map((s) => <li key={s}>{s}</li>)}</ul>
      <p className="mt-1 text-xs italic text-muted">{d.limitations}</p>
    </>
  );
}

function Compare({ m }) {
  const others = useList("models-admin", "/models/", { monument: m.monument });
  const [other, setOther] = useState("");
  const [res, setRes] = useState(null);
  const toast = useToast();
  const run = () => api.post(`/models/${m.id}/compare/`, { other }).then((r) => setRes(r.data)).catch((e) => toast(errorMessage(e), "bad"));
  return (
    <>
      <div className="flex gap-2">
        <select aria-label="Compare with" className={inputCls + " max-w-xs"} value={other} onChange={(e) => setOther(e.target.value)}>
          <option value="">Choose another version</option>
          {others.data?.filter((o) => o.id !== m.id).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <Button disabled={!other} onClick={run}>Compare</Button>
      </div>
      {res && <div className="mt-2 text-sm"><Badge tone="info">{res.label}</Badge><pre className="mt-1 whitespace-pre-wrap bg-cream p-2 text-xs">{JSON.stringify(res.metrics, null, 2)}</pre><p className="text-xs italic text-muted">{res.limitations}</p></div>}
    </>
  );
}

export function ModelDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["model-admin", id], queryFn: () => api.get(`/models/${id}/`).then((r) => r.data) });
  const act = useAct(["model-admin", "models-admin"]);
  const [del, setDel] = useState(false);
  return (
    <Loadable q={q}>{(m) => (
      <>
        <Link to="/admin/models" className="inline-flex items-center gap-1 text-sm text-muted hover:text-gold-dark">&larr; Models</Link>
        <H1 right={<StatusBadge status={m.status} />}>{m.label}</H1>
        <Notice tone="info">{m.provenance_text}</Notice>
        <div className="my-3 flex flex-wrap gap-2">
          <Link to={`/viewer/${m.id}`}><Button variant="ghost">Open in viewer</Button></Link>
          <Link to={`/admin/models/${m.id}/hotspots`}><Button variant="ghost">Edit hotspots ({m.hotspot_count})</Button></Link>
          <Button onClick={() => act.mutate({ url: `/models/${m.id}/publish/`, data: { publish: m.status !== "published" } })}>{m.status === "published" ? "Unpublish" : "Publish"}</Button>
          <Button variant="danger" onClick={() => setDel(true)}>Delete</Button>
        </div>
        <dl className="mb-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-muted">Kind</dt><dd>{m.kind}</dd></div><div><dt className="text-muted">Format</dt><dd>{m.file_format}</dd></div>
          <div><dt className="text-muted">Size</dt><dd>{fmtBytes(m.file_size_bytes)}</dd></div><div><dt className="text-muted">Created</dt><dd>{fmtDate(m.created_at)}</dd></div>
        </dl>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4"><h2 className="text-xl">Quality report</h2><Quality id={m.id} /></Card>
          <Card className="p-4"><h2 className="text-xl">Photo coverage</h2><Coverage id={m.id} /></Card>
          <Card className="p-4 lg:col-span-2"><h2 className="text-xl">Compare with another version</h2><Compare m={m} /></Card>
        </div>
        <ConfirmDialog open={del} title="Delete this model version?" requireText="DELETE" onCancel={() => setDel(false)}
          onConfirm={() => act.mutate({ method: "delete", url: `/models/${m.id}/` }, { onSuccess: () => nav("/admin/models") })}>
          The model files and its hotspots will be removed permanently.
        </ConfirmDialog>
      </>
    )}</Loadable>
  );
}

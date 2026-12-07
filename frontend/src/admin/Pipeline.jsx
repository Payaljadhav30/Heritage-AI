import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { Badge, Button, Card, ConfirmDialog, Field, Notice, StatusBadge, fmtBytes, fmtDate, inputCls, useToast } from "../components/ui";
import { H1, Loadable, MonumentSelect, useAct, useList } from "./common";

const LABEL_TONE = { good: "ok", acceptable: "info", poor: "bad", possible_duplicate: "warn", needs_review: "warn" };
const ACTIVE = ["queued", "pending", "running", "processing", "cancelling"];

export function Collections() {
  const [monument, setMonument] = useState("");
  const q = useList("collections", "/collections/", { monument: monument || undefined });
  const act = useAct(["collections"], "Collection created.");
  const [form, setForm] = useState({ monument: "", title: "" });
  return (
    <>
      <H1 right={<MonumentSelect value={monument} onChange={setMonument} />}>Photo collections</H1>
      <Card className="mb-4 p-4">
        <h2 className="text-xl">New collection</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <MonumentSelect value={form.monument} onChange={(v) => setForm({ ...form, monument: v })} />
          <input className={inputCls + " max-w-xs"} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Button disabled={!form.monument || !form.title} onClick={() => act.mutate({ url: "/collections/", data: form }, { onSuccess: () => setForm({ monument: "", title: "" }) })}>Create</Button>
        </div>
      </Card>
      <Loadable q={q}>{(rows) => rows.length ? (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th>Title</th><th>Monument</th><th>Photos</th><th>Status</th><th>Created</th></tr></thead>
          <tbody>{rows.map((c) => (
            <tr key={c.id} className="border-t border-parchment">
              <td className="py-2"><Link className="underline" to={`/admin/collections/${c.id}`}>{c.title}</Link></td>
              <td>{c.monument_name}</td><td>{c.photo_count}</td><td><StatusBadge status={c.status} /></td><td>{fmtDate(c.created_at)}</td>
            </tr>))}</tbody>
        </table>
      ) : <p className="text-sm text-muted">No collections yet.</p>}</Loadable>
    </>
  );
}

function JobWatcher({ jobId, onDone }) {
  const q = useQuery({
    queryKey: ["job", jobId], queryFn: () => api.get(`/jobs/${jobId}/`).then((r) => r.data),
    refetchInterval: (query) => (ACTIVE.includes(query.state.data?.status) ? 1500 : false),
  });
  const j = q.data;
  if (!j) return null;
  if (!ACTIVE.includes(j.status)) setTimeout(() => onDone?.(j), 0);
  return (
    <div className="mt-2 rounded border border-parchment p-2 text-sm" aria-live="polite">
      Job #{j.id}: <StatusBadge status={j.status} /> {j.current_stage && <span className="text-muted">({j.current_stage})</span>}
      {j.error && <p className="text-bad">{j.error}</p>}
    </div>
  );
}

export function CollectionDetail() {
  const { id } = useParams();
  const toast = useToast();
  const col = useQuery({ queryKey: ["collection", id], queryFn: () => api.get(`/collections/${id}/`).then((r) => r.data) });
  const photos = useQuery({ queryKey: ["photos", id], queryFn: () => api.get(`/collections/${id}/photos/`).then((r) => r.data) });
  const report = useQuery({ queryKey: ["report", id], queryFn: () => api.get(`/collections/${id}/report/`).then((r) => r.data), retry: false });
  const act = useAct(["collection", "photos", "report", "collections"]);
  const [jobId, setJobId] = useState(null);
  const [uploading, setUploading] = useState(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [profile, setProfile] = useState("preview");
  const [precheck, setPrecheck] = useState(null);

  const upload = async (files) => {
    const fd = new FormData();
    [...files].forEach((f) => fd.append("files", f));
    setUploading(0);
    try {
      const r = await api.post(`/collections/${id}/photos/`, fd, { onUploadProgress: (e) => setUploading(e.total ? Math.round((100 * e.loaded) / e.total) : null) });
      const rej = r.data.rejected || [];
      toast(`${r.data.accepted?.length ?? 0} accepted${rej.length ? `, ${rej.length} rejected` : ""}.`, rej.length ? "error" : "ok");
      rej.forEach((x) => toast(`${x.file}: ${x.reason}`, "bad"));
      photos.refetch(); col.refetch();
    } catch (e) { toast(errorMessage(e), "bad"); }
    setUploading(null);
  };

  const analyse = () => api.post(`/collections/${id}/analyse/`, { feature_groups: true }).then((r) => setJobId(r.data.id)).catch((e) => toast(errorMessage(e), "bad"));
  const runPrecheck = () => api.post("/reconstructions/precheck/", { collection: id, profile }).then((r) => setPrecheck(r.data)).catch((e) => toast(errorMessage(e), "bad"));

  return (
    <Loadable q={col}>{(c) => (
      <>
        <Link to="/admin/collections" className="inline-flex items-center gap-1 text-sm text-muted hover:text-gold-dark">&larr; Collections</Link>
        <H1 right={<StatusBadge status={c.status} />}>{c.title}</H1>
        <p className="mb-3 text-sm text-muted">{c.monument_name}, {c.photo_count} photos</p>
        {c.review_reason && <Notice>{c.review_reason}</Notice>}

        {c.status !== "approved" && (
          <Card className="mb-4 p-4">
            <h2 className="text-xl">Upload photos</h2>
            <p className="text-xs text-muted">JPEG, PNG or WebP. Each file is verified on the server; originals are kept unchanged.</p>
            <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="mt-2" aria-label="Choose photos" onChange={(e) => e.target.files.length && upload(e.target.files)} />
            {uploading != null && <p className="mt-1 text-sm" aria-live="polite">Uploading {uploading}%</p>}
          </Card>
        )}

        <Card className="mb-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl">Photo quality analysis</h2>
            <Button onClick={analyse} disabled={!c.photo_count || !!jobId}>Run analysis</Button>
          </div>
          {jobId && <JobWatcher jobId={jobId} onDone={() => { setJobId(null); report.refetch(); photos.refetch(); }} />}
          {report.data ? (
            <div className="mt-3 text-sm">
              <p><Badge tone={report.data.sufficiency === "sufficient" ? "ok" : "warn"}>{report.data.sufficiency}</Badge> {report.data.sufficiency_reason}</p>
              <div className="mt-2 flex flex-wrap gap-3">{Object.entries(report.data.totals).map(([k, v]) => <span key={k}><b>{v}</b> {k.replaceAll("_", " ")}</span>)}</div>
              {report.data.recommendations?.length > 0 && <ul className="mt-2 list-disc pl-5">{report.data.recommendations.map((r) => <li key={r}>{r}</li>)}</ul>}
              <p className="mt-2 text-xs italic text-muted">{report.data.thresholds_note}</p>
              {report.data.feature_groups?.length > 0 && <p className="mt-1 text-xs">Feature-match groups (ORB): {report.data.feature_groups.map((g) => g.photo_ids?.length ?? g.length).join(", ")} photos.</p>}
            </div>
          ) : <p className="mt-2 text-sm text-muted">No analysis yet.</p>}
        </Card>

        <Loadable q={photos}>{(rows) => (
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {rows.map((p) => (
              <Card key={p.id} className={`overflow-hidden ${p.excluded ? "opacity-50" : ""}`}>
                <img src={p.url} alt={p.original_filename} loading="lazy" className="h-32 w-full object-cover" />
                <div className="space-y-1 p-2 text-xs">
                  <p className="truncate" title={p.original_filename}>{p.original_filename}</p>
                  <p className="text-muted">{p.width}×{p.height}, {fmtBytes(p.size_bytes)}</p>
                  {p.analysis ? <>
                    <Badge tone={LABEL_TONE[p.analysis.label]}>{p.analysis.label.replaceAll("_", " ")}</Badge>
                    <p>Sharpness {p.analysis.blur_variance.toFixed(0)}, brightness {p.analysis.brightness.toFixed(0)}</p>
                    {p.analysis.reasons?.map((r) => <p key={r} className="text-muted">{r}</p>)}
                  </> : <p className="italic text-muted">Not analysed</p>}
                  {c.status !== "approved" && <div className="flex gap-1">
                    <button className="underline" onClick={() => act.mutate({ method: "patch", url: `/photos/${p.id}/`, data: { excluded: !p.excluded } })}>{p.excluded ? "Include" : "Exclude"}</button>
                    <button className="text-bad underline" onClick={() => setConfirm(p)}>Delete</button>
                  </div>}
                </div>
              </Card>))}
          </div>
        )}</Loadable>

        <Card className="mb-4 p-4">
          <h2 className="text-xl">Review</h2>
          {["draft", "photos_uploaded", "rejected"].includes(c.status) && <Button className="mt-2" onClick={() => act.mutate({ url: `/collections/${id}/submit-for-review/` })}>Submit for review</Button>}
          {c.status === "under_review" && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={() => act.mutate({ url: `/collections/${id}/approve/` })}>Approve</Button>
              <input className={inputCls + " max-w-sm"} placeholder="Reason for rejection" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button variant="danger" onClick={() => act.mutate({ url: `/collections/${id}/reject/`, data: { reason } })}>Reject</Button>
            </div>
          )}
          {c.status === "approved" && <p className="mt-2 text-sm">Approved {fmtDate(c.reviewed_at)}. Photos are locked.</p>}
        </Card>

        {c.status === "approved" && (
          <Card className="p-4">
            <h2 className="text-xl">Start reconstruction</h2>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Field label="Profile">
                <select className={inputCls} value={profile} onChange={(e) => { setProfile(e.target.value); setPrecheck(null); }}>
                  <option value="preview">Preview (sparse only, fastest)</option><option value="standard">Standard (dense + mesh)</option><option value="high">High (slow)</option>
                </select>
              </Field>
              <Button variant="ghost" onClick={runPrecheck}>Check resources</Button>
              <Button onClick={() => act.mutate({ url: "/reconstructions/", data: { collection: id, profile } }, { onSuccess: (r) => { window.location.assign(`/admin/reconstructions/${r.id}`); } })}>Start</Button>
            </div>
            {precheck && <pre className="mt-2 whitespace-pre-wrap rounded bg-cream p-2 text-xs">{precheck.ok === false ? precheck.detail : JSON.stringify(precheck, null, 2)}</pre>}
          </Card>
        )}
        <ConfirmDialog open={!!confirm} title="Delete photo?" onCancel={() => setConfirm(null)}
          onConfirm={() => { act.mutate({ method: "delete", url: `/photos/${confirm.id}/` }); setConfirm(null); }}>
          {confirm?.original_filename} will be removed permanently.
        </ConfirmDialog>
      </>
    )}</Loadable>
  );
}

export function Reconstructions() {
  const q = useList("runs", "/reconstructions/", undefined, { refetchInterval: 5000 });
  return (
    <>
      <H1>Reconstructions</H1>
      <Notice tone="info">Start a run from an approved photo collection. Statuses come straight from the run record; no progress percentage is shown because COLMAP/OpenMVS do not report one reliably.</Notice>
      <Loadable q={q}>{(rows) => rows.length ? (
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-left text-muted"><th>#</th><th>Collection</th><th>Profile</th><th>Status</th><th>Result</th><th>Images</th><th>Created</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-parchment">
              <td className="py-2"><Link className="underline" to={`/admin/reconstructions/${r.id}`}>{r.id}</Link></td>
              <td>{r.collection_title} <span className="text-muted">({r.monument_name})</span></td><td>{r.profile}</td>
              <td><StatusBadge status={r.status} /></td><td>{r.result_kind || "-"}</td>
              <td>{r.registered_images ?? "-"}/{r.image_count}</td><td>{fmtDate(r.created_at)}</td>
            </tr>))}</tbody>
        </table>
      ) : <p className="mt-3 text-sm text-muted">No runs yet.</p>}</Loadable>
    </>
  );
}

export function RunDetail() {
  const { id } = useParams();
  const run = useQuery({
    queryKey: ["run", id], queryFn: () => api.get(`/reconstructions/${id}/`).then((r) => r.data),
    refetchInterval: (query) => (ACTIVE.includes(query.state.data?.status) ? 2000 : false),
  });
  const [showLogs, setShowLogs] = useState(false);
  const logs = useQuery({ queryKey: ["run-logs", id], queryFn: () => api.get(`/reconstructions/${id}/logs/`).then((r) => r.data), enabled: showLogs });
  const act = useAct(["run"]);
  return (
    <Loadable q={run}>{(r) => (
      <>
        <Link to="/admin/reconstructions" className="inline-flex items-center gap-1 text-sm text-muted hover:text-gold-dark">&larr; Reconstructions</Link>
        <H1 right={<StatusBadge status={r.status} />}>Run #{r.id}: {r.collection_title}</H1>
        <dl className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-muted">Profile</dt><dd>{r.profile}</dd></div>
          <div><dt className="text-muted">Registered</dt><dd>{r.registered_images ?? "-"}/{r.image_count}</dd></div>
          <div><dt className="text-muted">Peak memory</dt><dd>{r.peak_memory_mb ? `${r.peak_memory_mb.toFixed(0)} MB` : "-"}</dd></div>
          <div><dt className="text-muted">Result</dt><dd>{r.result_kind || "-"}</dd></div>
        </dl>
        {r.failure_reason && <Notice tone={r.status === "failed" ? "bad" : "warn"}>{r.failure_reason}</Notice>}
        <div className="my-3 flex flex-wrap gap-2">
          {ACTIVE.includes(r.status) && <Button variant="danger" onClick={() => act.mutate({ url: `/reconstructions/${id}/cancel/` })}>Cancel</Button>}
          {["failed", "cancelled"].includes(r.status) && <Button onClick={() => act.mutate({ url: `/reconstructions/${id}/retry/` })}>Retry (resume from last completed stage)</Button>}
          {r.model_version_id && <Link to={`/admin/models/${r.model_version_id}`}><Button variant="ghost">Open model version</Button></Link>}
          <Button variant="ghost" onClick={() => { setShowLogs(true); logs.refetch(); }}>View logs</Button>
        </div>
        <ol className="space-y-1">
          {r.stages.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 rounded border border-parchment p-2 text-sm">
              <span className="w-6 text-muted">{s.order + 1}</span><span className="w-44 font-medium">{s.name.replaceAll("_", " ")}</span>
              <StatusBadge status={s.status} />
              {s.seconds != null && <span className="text-muted">{s.seconds.toFixed(1)} s</span>}
              {s.message && <span className="w-full whitespace-pre-wrap text-xs text-muted">{s.message}</span>}
            </li>))}
        </ol>
        {r.tool_versions && Object.keys(r.tool_versions).length > 0 && <p className="mt-2 text-xs text-muted">Tools: {Object.entries(r.tool_versions).map(([k, v]) => `${k} ${typeof v === "object" ? Object.values(v).filter((x) => typeof x === "string").join(" ") : v}`).join(", ")}</p>}
        {showLogs && logs.data && (
          <div className="mt-4 space-y-2">
            {logs.data.stages.filter((s) => s.log || s.command).map((s) => (
              <details key={s.name} className="rounded border border-parchment p-2">
                <summary className="cursor-pointer text-sm">{s.name} (exit {s.exit_code ?? "-"})</summary>
                {s.command && <code className="block break-all text-xs">{s.command}</code>}
                <pre className="mt-1 max-h-80 overflow-auto whitespace-pre-wrap bg-cream p-2 text-xs">{s.log}</pre>
              </details>))}
          </div>
        )}
      </>
    )}</Loadable>
  );
}

import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Badge, Button, Card, ConfirmDialog, Field, Notice, StatusBadge, fmtDate, inputCls } from "../components/ui";
import ModelScene from "../viewer/ModelScene";
import { H1, Loadable, MonumentSelect, useAct, useList } from "./common";

const KINDS = [
  ["historical_background", "Historical background"], ["construction_period", "Construction period"],
  ["rulers_dynasties", "Rulers and dynasties"], ["architectural_style", "Architectural style"],
  ["construction_techniques", "Construction techniques"], ["important_elements", "Important elements"],
  ["cultural_importance", "Cultural importance"], ["religious_social_significance", "Religious and social significance"],
  ["events", "Events"], ["restoration_conservation", "Restoration and conservation"],
];

function Sources({ monument }) {
  const q = useList("sources", "/sources/", { monument });
  const act = useAct(["sources"]);
  const [f, setF] = useState({ title: "", url: "", publisher: "", kind: "web" });
  const [passage, setPassage] = useState({});
  return (
    <Card className="mb-4 p-4">
      <h2 className="text-xl">Sources</h2>
      <p className="text-xs text-muted">Fetching respects robots.txt and is rate-limited. Where a site cannot be fetched, paste the passage manually with its URL.</p>
      <Loadable q={q}>{(rows) => (
        <ul className="mt-2 space-y-2 text-sm">{rows.map((s) => (
          <li key={s.id} className="rounded border border-parchment p-2">
            <a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.title}</a> <span className="text-muted">({s.publisher || s.kind}), {s.passage_count} passages, {s.retrieved_at ? `retrieved ${fmtDate(s.retrieved_at)}` : "not retrieved"}</span>
            {s.notes && <p className="text-xs text-muted">{s.notes}</p>}
            <div className="mt-1 flex gap-2">
              <textarea rows={2} className={inputCls} placeholder="Paste a passage from this source" value={passage[s.id] || ""} onChange={(e) => setPassage({ ...passage, [s.id]: e.target.value })} />
              <Button variant="ghost" disabled={!passage[s.id]} onClick={() => act.mutate({ url: `/sources/${s.id}/passages/`, data: { text: passage[s.id] } }, { onSuccess: () => setPassage({ ...passage, [s.id]: "" }) })}>Add</Button>
            </div>
          </li>))}</ul>
      )}</Loadable>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <input className={inputCls} placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className={inputCls} placeholder="URL" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <input className={inputCls} placeholder="Publisher" value={f.publisher} onChange={(e) => setF({ ...f, publisher: e.target.value })} />
        <div className="flex gap-2">
          <Button disabled={!f.title || !f.url} onClick={() => act.mutate({ url: "/sources/", data: { ...f, monument } }, { onSuccess: () => setF({ title: "", url: "", publisher: "", kind: "web" }) })}>Add source</Button>
          <Button variant="ghost" onClick={() => act.mutate({ url: "/sources/fetch/", data: { monument } }, {})}>Fetch all</Button>
        </div>
      </div>
    </Card>
  );
}

function SectionCard({ s, sources }) {
  const act = useAct(["sections"]);
  const [body, setBody] = useState(s.body);
  const [srcIds, setSrcIds] = useState(s.sources.map((x) => x.id));
  const dirty = body !== s.body || srcIds.join() !== s.sources.map((x) => x.id).join();
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg">{s.kind_display}</h3><Badge>{s.language}</Badge><StatusBadge status={s.label} />
        {s.is_published ? <Badge tone="ok">Published</Badge> : <Badge>Unpublished</Badge>}
        {s.machine_translated && <Badge tone="warn">Machine translated</Badge>}<Badge>{s.origin}</Badge>
      </div>
      {s.notices?.map((n) => <p key={n} className="mt-1 text-xs text-warn">{n}</p>)}
      <textarea aria-label={`Body: ${s.kind_display}`} rows={5} className={inputCls + " mt-2"} value={body} onChange={(e) => setBody(e.target.value)} />
      <fieldset className="mt-2 text-sm"><legend className="text-muted">Sources supporting this section</legend>
        {sources.map((src) => (
          <label key={src.id} className="mr-3 inline-flex items-center gap-1">
            <input type="checkbox" checked={srcIds.includes(src.id)} onChange={(e) => setSrcIds(e.target.checked ? [...srcIds, src.id] : srcIds.filter((i) => i !== src.id))} />{src.title}
          </label>))}
      </fieldset>
      {s.claims?.length > 0 && (
        <details className="mt-2"><summary className="cursor-pointer text-sm">Claims ({s.claims.length})</summary>
          <ul className="mt-1 space-y-1 text-sm">{s.claims.map((c) => (
            <li key={c.id} className="rounded bg-cream p-2"><StatusBadge status={c.status} /> {c.text}
              {c.passages?.map((p) => <blockquote key={p.id} className="mt-1 border-l-2 border-gold pl-2 text-xs text-muted">{p.text.slice(0, 300)}</blockquote>)}
              {c.status !== "rejected" && <button className="ml-2 text-xs text-bad underline" onClick={() => act.mutate({ url: `/sections/${s.id}/claims/${c.id}/reject/`, data: { reason: "Rejected by administrator" } })}>Reject claim</button>}
            </li>))}</ul>
        </details>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!dirty} onClick={() => act.mutate({ method: "patch", url: `/sections/${s.id}/`, data: { body, source_ids: srcIds } })}>Save (removes verification)</Button>
        {s.label !== "verified" ? <Button disabled={dirty} onClick={() => act.mutate({ url: `/sections/${s.id}/verify/` })}>Verify</Button>
          : <Button variant="ghost" onClick={() => act.mutate({ url: `/sections/${s.id}/unverify/` })}>Unverify</Button>}
        <Button variant="ghost" onClick={() => act.mutate({ url: `/sections/${s.id}/publish/`, data: { publish: !s.is_published } })}>{s.is_published ? "Unpublish" : "Publish"}</Button>
        {s.language === "en" && <>
          <Button variant="ghost" onClick={() => act.mutate({ url: `/sections/${s.id}/translate/`, data: { language: "hi" } })}>Translate → Hindi</Button>
          <Button variant="ghost" onClick={() => act.mutate({ url: `/sections/${s.id}/translate/`, data: { language: "mr" } })}>Translate → Marathi</Button>
          {s.label === "verified" && <Button variant="ghost" onClick={() => act.mutate({ url: `/sections/${s.id}/draft-quiz/` }, {})}>Draft quiz questions</Button>}
        </>}
      </div>
      {s.verified_at && <p className="mt-1 text-xs text-muted">Verified {fmtDate(s.verified_at)}</p>}
    </Card>
  );
}

export function Content() {
  const [monument, setMonument] = useState("");
  const ai = useQuery({ queryKey: ["ai-status"], queryFn: () => api.get("/system/ai-status/").then((r) => r.data) });
  const sections = useList("sections", "/sections/", { monument }, { enabled: !!monument });
  const sources = useList("sources", "/sources/", { monument }, { enabled: !!monument });
  const act = useAct(["sections"], "Drafting job queued.");
  const [kinds, setKinds] = useState([]);
  const [newKind, setNewKind] = useState(KINDS[0][0]);
  return (
    <>
      <H1 right={<MonumentSelect value={monument} onChange={setMonument} />}>AI content verification</H1>
      {ai.data && (ai.data.enabled ? <Notice tone="ok">AI provider: {ai.data.message}</Notice> : <Notice>AI drafting is disabled: {ai.data.message} Manual sections still work.</Notice>)}
      <p className="my-2 text-sm text-muted">AI drafts are never shown to learners as verified. A section becomes "Verified" only when you press Verify; any later edit removes it.</p>
      {!monument ? <p className="text-sm">Choose a monument.</p> : (
        <>
          <Sources monument={monument} />
          <Card className="mb-4 p-4">
            <h2 className="text-xl">Draft sections</h2>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">{KINDS.map(([k, l]) => (
              <label key={k} className="inline-flex items-center gap-1"><input type="checkbox" checked={kinds.includes(k)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} />{l}</label>))}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button disabled={!ai.data?.enabled || !kinds.length} onClick={() => act.mutate({ url: "/sections/draft/", data: { monument, kinds } })}>Draft with AI from sources</Button>
              <select aria-label="Section type" className={inputCls + " max-w-xs"} value={newKind} onChange={(e) => setNewKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <Button variant="ghost" onClick={() => act.mutate({ url: "/sections/", data: { monument, kind: newKind, language: "en", body: "" } })}>Add manual section</Button>
            </div>
          </Card>
          <Loadable q={sections}>{(rows) => rows.length ? (
            <div className="space-y-3">{rows.map((s) => <SectionCard key={`${s.id}-${s.updated_at}`} s={s} sources={sources.data || []} />)}</div>
          ) : <p className="text-sm text-muted">No sections yet.</p>}</Loadable>
        </>
      )}
    </>
  );
}

const EMPTY_H = { title: "", category: "", style: "", description: "", purpose: "", historical_importance: "", cultural_importance: "", relation_to_monument: "", image_credit: "" };

export function HotspotEditor() {
  const { id } = useParams();
  const model = useQuery({ queryKey: ["model-admin", id], queryFn: () => api.get(`/models/${id}/`).then((r) => r.data) });
  const hs = useList("hotspots-admin", "/hotspots/", { model_version: id });
  const sources = useList("sources", "/sources/", { monument: model.data?.monument }, { enabled: !!model.data });
  const tours = useList("tours-admin", "/tours/", { model_version: id });
  const act = useAct(["hotspots-admin", "tours-admin"]);
  const [placing, setPlacing] = useState(false);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [scale, setScale] = useState({ points: [], dist: "" });
  const [scaleMode, setScaleMode] = useState(false);

  const onPick = ({ point, normal }) => {
    if (scaleMode) { setScale((s) => ({ ...s, points: s.points.length >= 2 ? [point] : [...s.points, point] })); return; }
    if (placing) { setEdit({ ...EMPTY_H, position: point, normal, source_ids: [], is_new: true }); setPlacing(false); }
    else if (edit) setEdit({ ...edit, position: point, normal });
  };
  const save = () => {
    const { is_new, id: hid, sources: _s, ...data } = edit;
    act.mutate(is_new ? { url: "/hotspots/", data: { ...data, model_version: id } } : { method: "patch", url: `/hotspots/${hid}/`, data }, { onSuccess: () => setEdit(null) });
  };
  const fields = [["title", "Title"], ["category", "Category"], ["style", "Style"], ["description", "Description"], ["purpose", "Purpose"],
    ["historical_importance", "Historical importance"], ["cultural_importance", "Cultural importance"], ["relation_to_monument", "Relation to the monument"], ["image_credit", "Image credit"]];
  const tour = tours.data?.[0];

  return (
    <Loadable q={model}>{(m) => (
      <>
        <Link to={`/admin/models/${id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-gold-dark">&larr; {m.label}</Link>
        <H1>Hotspot editor</H1>
        <div className="mb-2 flex flex-wrap gap-2">
          <Button aria-pressed={placing} onClick={() => { setPlacing(!placing); setScaleMode(false); }}>{placing ? "Click on the model" : "Add hotspot"}</Button>
          <Button variant="ghost" aria-pressed={scaleMode} onClick={() => { setScaleMode(!scaleMode); setPlacing(false); }}>Scale calibration</Button>
        </div>
        {scaleMode && (
          <Card className="mb-2 p-3 text-sm">
            Click two points whose real distance you know ({scale.points.length}/2).
            <div className="mt-1 flex gap-2">
              <input type="number" step="any" className={inputCls + " max-w-[10rem]"} placeholder="Distance in metres" value={scale.dist} onChange={(e) => setScale({ ...scale, dist: e.target.value })} />
              <Button disabled={scale.points.length < 2 || !scale.dist} onClick={() => act.mutate({ url: "/scale/", data: { model_version: id, point_a: scale.points[0], point_b: scale.points[1], real_distance_m: scale.dist, note: "Set in hotspot editor" } }, { onSuccess: () => { setScaleMode(false); setScale({ points: [], dist: "" }); } })}>Save calibration</Button>
            </div>
            <p className="mt-1 text-xs text-muted">Measurements in the viewer will be approximate and depend on this calibration.</p>
          </Card>
        )}
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="h-[60vh] overflow-hidden rounded-lg border border-parchment">
            <ModelScene url={m.display_url} format={m.file_format} hotspots={hs.data || []} selectedId={edit?.id}
              onSelectHotspot={(h) => setEdit({ ...h, source_ids: h.sources.map((s) => s.id) })} onPick={onPick}
              extraMarkers={[...(scaleMode ? scale.points : []), ...(edit?.is_new && edit.position ? [edit.position] : [])]} fitKey={m.id} />
          </div>
          <div className="space-y-3">
            {edit ? (
              <Card className="p-3">
                <h2 className="text-lg">{edit.is_new ? "New hotspot" : `Edit: ${edit.title}`}</h2>
                <p className="text-xs text-muted">Click on the model to move it. Position: {edit.position?.map((v) => v.toFixed(2)).join(", ")}</p>
                {fields.map(([k, l]) => (
                  <Field key={k} label={l}>{["description", "historical_importance", "cultural_importance", "relation_to_monument", "purpose"].includes(k)
                    ? <textarea rows={2} className={inputCls} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
                    : <input className={inputCls} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />}</Field>))}
                <fieldset className="text-sm"><legend className="text-muted">References</legend>
                  {(sources.data || []).map((s) => <label key={s.id} className="block"><input type="checkbox" checked={edit.source_ids?.includes(s.id)} onChange={(e) => setEdit({ ...edit, source_ids: e.target.checked ? [...edit.source_ids, s.id] : edit.source_ids.filter((x) => x !== s.id) })} /> {s.title}</label>)}
                </fieldset>
                <label className="mt-1 block text-sm"><input type="checkbox" checked={!!edit.is_verified} onChange={(e) => setEdit({ ...edit, is_verified: e.target.checked })} /> Verified against references</label>
                <label className="block text-sm"><input type="checkbox" checked={!!edit.is_published} onChange={(e) => setEdit({ ...edit, is_published: e.target.checked })} /> Published</label>
                <div className="mt-2 flex gap-2"><Button disabled={!edit.title} onClick={save}>Save</Button><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
                  {!edit.is_new && <Button variant="danger" onClick={() => setDel(edit)}>Delete</Button>}</div>
              </Card>
            ) : <p className="text-sm text-muted">Select a marker to edit it, or add a new hotspot.</p>}
            <Card className="p-3">
              <h2 className="text-lg">Hotspots ({hs.data?.length || 0})</h2>
              <ol className="list-decimal pl-5 text-sm">{(hs.data || []).map((h) => <li key={h.id}><button className="underline" onClick={() => setEdit({ ...h, source_ids: h.sources.map((s) => s.id) })}>{h.title}</button> {!h.is_published && <Badge>draft</Badge>}</li>)}</ol>
            </Card>
            <Card className="p-3">
              <h2 className="text-lg">Guided tour</h2>
              <p className="text-xs text-muted">Stops follow the hotspot order above.</p>
              {tour ? <p className="text-sm">{tour.title}: {tour.stops.length} stops, {tour.is_published ? "published" : "draft"}</p> : <p className="text-sm text-muted">No tour yet.</p>}
              <div className="mt-2 flex gap-2">
                <Button variant="ghost" disabled={!hs.data?.length} onClick={() => {
                  const data = { model_version: id, title: tour?.title || `Tour of ${m.monument_name}`, stop_hotspot_ids: hs.data.map((h) => h.id), is_published: true };
                  act.mutate(tour ? { method: "patch", url: `/tours/${tour.id}/`, data } : { url: "/tours/", data });
                }}>{tour ? "Update tour from hotspots" : "Create tour from hotspots"}</Button>
              </div>
            </Card>
          </div>
        </div>
        <ConfirmDialog open={!!del} title="Delete hotspot?" onCancel={() => setDel(null)}
          onConfirm={() => { act.mutate({ method: "delete", url: `/hotspots/${del.id}/` }); setDel(null); setEdit(null); }}>{del?.title}</ConfirmDialog>
      </>
    )}</Loadable>
  );
}

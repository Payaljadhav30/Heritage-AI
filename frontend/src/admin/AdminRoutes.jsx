import { useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { api } from "../api/client";
import { Badge, Button, Card, Field, Notice, StatusBadge, fmtDate, inputCls } from "../components/ui";
import { CAT } from "../components/MonumentCard";
import NotFound from "../pages/NotFound";
import { H1, Loadable, MonumentSelect, useAct, useList } from "./common";
import { Collections, CollectionDetail, Reconstructions, RunDetail } from "./Pipeline";
import { ImportModel, ModelDetail, Models } from "./Models";
import { Content, HotspotEditor } from "./Content";

const NAV = [
  ["", "Dashboard"], ["monuments", "Monuments"], ["collections", "Photo collections"], ["reconstructions", "Reconstructions"],
  ["models", "3D models"], ["import", "Import model"], ["content", "AI content"], ["quiz", "Quiz approval"],
  ["contributions", "Contributions"], ["system", "System check"], ["users", "Users"],
];

function AdminDashboard() {
  const q = useQuery({
    queryKey: ["admin-dash"],
    queryFn: async () => {
      const g = (p, params) => api.get(p, { params: { page_size: 1, ...params } }).then((r) => r.data.count);
      const [monuments, review, running, failed, models, pendingQ, pendingC] = await Promise.all([
        g("/monuments/"), g("/collections/", { status: "under_review" }), g("/reconstructions/", { status: "processing" }),
        g("/reconstructions/", { status: "failed" }), g("/models/"), g("/questions/", { status: "draft" }),
        g("/contributions/", { status: "pending" }),
      ]);
      return { monuments, review, running, failed, models, pendingQ, pendingC };
    },
  });
  const tiles = [
    ["Monuments", "monuments"], ["Collections awaiting review", "review"], ["Reconstructions running", "running"],
    ["Reconstructions failed", "failed"], ["3D model versions", "models"], ["Quiz questions pending", "pendingQ"],
    ["Contributions pending", "pendingC"],
  ];
  return (
    <>
      <H1>Admin dashboard</H1>
      <p className="mb-4 text-sm text-muted">All counts are live database counts.</p>
      <Loadable q={q}>{(d) => (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map(([label, k]) => <Card key={k} className="p-4"><p className="text-sm text-muted">{label}</p><p className="font-serif text-4xl">{d[k]}</p></Card>)}
        </div>
      )}</Loadable>
    </>
  );
}

function MonumentForm({ initial, onDone }) {
  const act = useAct(["monuments-admin"]);
  const { register, handleSubmit } = useForm({ defaultValues: initial || { category: "monument", status: "draft" } });
  const save = (v) => {
    const data = { ...v, unesco_year: v.unesco_year || null, latitude: v.latitude || null, longitude: v.longitude || null };
    act.mutate(initial ? { method: "patch", url: `/monuments/${initial.slug}/`, data } : { url: "/monuments/", data }, { onSuccess: onDone });
  };
  return (
    <form onSubmit={handleSubmit(save)} className="grid gap-3 sm:grid-cols-2">
      <Field label="Name"><input required className={inputCls} {...register("name")} /></Field>
      <Field label="Category"><select className={inputCls} {...register("category")}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="State"><input className={inputCls} {...register("state")} /></Field>
      <Field label="District"><input className={inputCls} {...register("district")} /></Field>
      <Field label="Period"><input className={inputCls} {...register("period")} /></Field>
      <Field label="Dynasty"><input className={inputCls} {...register("dynasty")} /></Field>
      <Field label="UNESCO year"><input type="number" className={inputCls} {...register("unesco_year")} /></Field>
      <Field label="Status"><select className={inputCls} {...register("status")}><option value="draft">Draft</option><option value="published">Published</option></select></Field>
      <Field label="Latitude"><input type="number" step="any" className={inputCls} {...register("latitude")} /></Field>
      <Field label="Longitude"><input type="number" step="any" className={inputCls} {...register("longitude")} /></Field>
      <div className="sm:col-span-2"><Field label="Summary"><textarea rows={3} className={inputCls} {...register("summary")} /></Field></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...register("is_demo_data")} /> Demonstration data (shows a warning label)</label>
      <div className="sm:col-span-2"><Button type="submit" disabled={act.isPending}>Save</Button></div>
    </form>
  );
}

function Monuments() {
  const q = useList("monuments-admin", "/monuments/");
  const [editing, setEditing] = useState(null);
  return (
    <>
      <H1 right={<Button onClick={() => setEditing({})}>Add monument</Button>}>Monuments</H1>
      {editing && (
        <Card className="mb-4 p-4">
          <h2 className="mb-2 text-xl">{editing.slug ? `Edit ${editing.name}` : "New monument"}</h2>
          <MonumentForm initial={editing.slug ? editing : null} onDone={() => setEditing(null)} />
          <Button variant="ghost" className="mt-2" onClick={() => setEditing(null)}>Cancel</Button>
        </Card>
      )}
      <Loadable q={q}>{(rows) => (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th>Name</th><th>Category</th><th>State</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.id} className="border-t border-parchment">
              <td className="py-2">{m.name} {m.is_demo_data && <Badge tone="warn">demo</Badge>}</td><td>{CAT[m.category]}</td><td>{m.state}</td>
              <td><StatusBadge status={m.status} /></td>
              <td><Button variant="ghost" onClick={async () => setEditing((await api.get(`/monuments/${m.slug}/`)).data)}>Edit</Button></td>
            </tr>))}</tbody>
        </table>
      )}</Loadable>
    </>
  );
}

function QuizApproval() {
  const [status, setStatus] = useState("draft");
  const q = useList("questions", "/questions/", { status });
  const act = useAct(["questions"]);
  return (
    <>
      <H1 right={<select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls + " w-40"}>{["draft", "approved", "rejected"].map((s) => <option key={s}>{s}</option>)}</select>}>Quiz approval</H1>
      <Notice tone="info">Questions are generated only from verified sections. Learners see a question only after you approve it.</Notice>
      <Loadable q={q}>{(rows) => rows.length ? (
        <ul className="mt-3 space-y-3">{rows.map((x) => (
          <Card key={x.id} className="p-4">
            <p className="text-xs text-muted">From section: {x.source_section_kind} · origin {x.origin}</p>
            <p className="font-medium">{x.text}</p>
            <ol className="ml-5 list-[upper-alpha] text-sm">{x.choices.map((c, i) => <li key={i} className={i === x.correct_index ? "font-semibold text-ok" : ""}>{c}</li>)}</ol>
            {x.explanation && <p className="mt-1 text-xs">{x.explanation}</p>}
            {x.status === "draft" && <div className="mt-2 flex gap-2">
              <Button onClick={() => act.mutate({ url: `/questions/${x.id}/approve/` })}>Approve</Button>
              <Button variant="danger" onClick={() => act.mutate({ url: `/questions/${x.id}/reject/` })}>Reject</Button>
            </div>}
          </Card>))}</ul>
      ) : <p className="mt-3 text-sm text-muted">No {status} questions.</p>}</Loadable>
    </>
  );
}

function Contributions() {
  const [status, setStatus] = useState("pending");
  const q = useList("contributions-admin", "/contributions/", { status });
  const act = useAct(["contributions-admin"]);
  const [form, setForm] = useState({});
  return (
    <>
      <H1 right={<select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls + " w-40"}>{["pending", "approved", "rejected"].map((s) => <option key={s}>{s}</option>)}</select>}>Contribution moderation</H1>
      <Loadable q={q}>{(rows) => rows.length ? (
        <div className="grid gap-3 md:grid-cols-2">{rows.map((c) => {
          const f = form[c.id] || { monument: c.monument || "", reason: "" };
          const set = (k, v) => setForm({ ...form, [c.id]: { ...f, [k]: v } });
          return (
            <Card key={c.id} className="p-4">
              <img src={c.photo_url} alt={c.description || "Contributed photo"} className="max-h-60 w-full rounded object-contain" />
              <p className="mt-2 text-sm"><b>{c.contributor_name || "Anonymous"}</b> · {c.licence || "no licence given"} · {fmtDate(c.created_at)}</p>
              <p className="text-sm">{c.description}</p>
              <p className="text-xs text-muted">{c.location_text} {c.gps_lat != null && `· GPS ${c.gps_lat.toFixed(4)}, ${c.gps_lon.toFixed(4)}`}</p>
              {c.suggested_monument_name && <Notice tone="info">GPS suggests: {c.suggested_monument_name} (suggestion only)</Notice>}
              <div className="mt-2 space-y-2">
                <MonumentSelect value={f.monument} onChange={(v) => set("monument", v)} />
                <input className={inputCls} placeholder="Reason (required to reject)" value={f.reason} onChange={(e) => set("reason", e.target.value)} />
                <div className="flex gap-2">
                  <Button onClick={() => act.mutate({ url: `/contributions/${c.id}/moderate/`, data: { status: "approved", monument: f.monument || undefined, reason: f.reason } })}>Approve</Button>
                  <Button variant="danger" onClick={() => act.mutate({ url: `/contributions/${c.id}/moderate/`, data: { status: "rejected", reason: f.reason } })}>Reject</Button>
                </div>
              </div>
              {c.history?.length > 0 && <ul className="mt-2 text-xs text-muted">{c.history.map((h, i) => <li key={i}>{h.from_status} → {h.to_status} {h.reason && `: ${h.reason}`} ({fmtDate(h.created_at)})</li>)}</ul>}
            </Card>);
        })}</div>
      ) : <p className="text-sm text-muted">No {status} contributions.</p>}</Loadable>
    </>
  );
}

function SystemCheck() {
  const tools = useQuery({ queryKey: ["tools"], queryFn: () => api.get("/system/tools/").then((r) => r.data) });
  const ai = useQuery({ queryKey: ["ai-status"], queryFn: () => api.get("/system/ai-status/").then((r) => r.data) });
  return (
    <>
      <H1>System and tool check</H1>
      <p className="mb-3 text-sm text-muted">Detected live on the server, by running each tool's help/version command.</p>
      <Card className="mb-4 p-4"><h2 className="text-xl">Reconstruction tools</h2>
        <Loadable q={tools}>{(d) => <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-cream p-3 text-xs">{JSON.stringify(d, null, 2)}</pre>}</Loadable>
      </Card>
      <Card className="p-4"><h2 className="text-xl">AI provider</h2>
        <Loadable q={ai}>{(d) => <>{d.enabled ? <Badge tone="ok">Enabled</Badge> : <Badge tone="warn">Disabled</Badge>}<p className="mt-1 text-sm">{d.message}</p></>}</Loadable>
      </Card>
    </>
  );
}

function Users() {
  const q = useList("users", "/admin/users/");
  const act = useAct(["users"]);
  return (
    <>
      <H1>Users</H1>
      <Loadable q={q}>{(rows) => (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th>Username</th><th>Email</th><th>Role</th><th>Active</th><th>Joined</th></tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id} className="border-t border-parchment">
              <td className="py-2">{u.username}</td><td>{u.email}</td>
              <td><select aria-label={`Role for ${u.username}`} value={u.role} onChange={(e) => act.mutate({ method: "patch", url: `/admin/users/${u.id}/`, data: { role: e.target.value } })} className="rounded border border-sand px-1">
                {["student", "teacher", "researcher", "contributor", "admin"].map((r) => <option key={r}>{r}</option>)}</select></td>
              <td><input type="checkbox" aria-label={`Active: ${u.username}`} checked={u.is_active} onChange={(e) => act.mutate({ method: "patch", url: `/admin/users/${u.id}/`, data: { is_active: e.target.checked } })} /></td>
              <td>{fmtDate(u.date_joined)}</td>
            </tr>))}</tbody>
        </table>
      )}</Loadable>
    </>
  );
}

export default function AdminRoutes() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
      <nav aria-label="Admin" className="md:w-52 md:shrink-0">
        <ul className="flex flex-wrap gap-1 md:flex-col">
          {NAV.map(([to, label]) => (
            <li key={to}><NavLink end to={`/admin/${to}`} className={({ isActive }) => `block rounded px-3 py-1.5 text-sm ${isActive ? "bg-gold text-ivory" : "hover:bg-cream"}`}>{label}</NavLink></li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1">
        <Routes>
          <Route index element={<AdminDashboard />} />
          <Route path="monuments" element={<Monuments />} />
          <Route path="collections" element={<Collections />} />
          <Route path="collections/:id" element={<CollectionDetail />} />
          <Route path="reconstructions" element={<Reconstructions />} />
          <Route path="reconstructions/:id" element={<RunDetail />} />
          <Route path="models" element={<Models />} />
          <Route path="models/:id" element={<ModelDetail />} />
          <Route path="models/:id/hotspots" element={<HotspotEditor />} />
          <Route path="import" element={<ImportModel />} />
          <Route path="content" element={<Content />} />
          <Route path="quiz" element={<QuizApproval />} />
          <Route path="contributions" element={<Contributions />} />
          <Route path="system" element={<SystemCheck />} />
          <Route path="users" element={<Users />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

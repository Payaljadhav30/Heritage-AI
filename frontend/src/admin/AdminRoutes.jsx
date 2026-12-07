import { useState } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, Box, Camera, Cpu, FileText, Images, Landmark, LayoutDashboard, ListChecks, Upload, Users as Users2 } from "lucide-react";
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
  ["Overview", [["", "Dashboard", LayoutDashboard], ["monuments", "Monuments", Landmark]]],
  ["Pipeline", [["collections", "Photo collections", Images], ["reconstructions", "Reconstructions", Cpu],
    ["models", "3D models", Box], ["import", "Import model", Upload]]],
  ["Review", [["content", "AI content", FileText], ["quiz", "Quiz approval", ListChecks], ["contributions", "Contributions", Camera]]],
  ["System", [["system", "System check", Activity], ["users", "Users", Users2]]],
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
    ["Collections awaiting review", "review", "collections"], ["Quiz questions pending", "pendingQ", "quiz"],
    ["Contributions pending", "pendingC", "contributions"], ["Reconstructions failed", "failed", "reconstructions"],
  ];
  const totals = [["Monuments", "monuments"], ["3D model versions", "models"], ["Reconstructions running", "running"]];
  return (
    <>
      <H1>Admin dashboard</H1>
      <p className="mb-6 text-sm text-muted">All counts are live database counts.</p>
      <Loadable q={q}>{(d) => (
        <>
          <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-panel sm:grid-cols-3 sm:divide-x sm:divide-on-panel/10">
            {totals.map(([label, k]) => (
              <div key={k} className="px-6 py-5"><p className="font-serif text-5xl text-on-panel">{d[k]}</p><p className="mt-1 text-sm text-on-panel/65">{label}</p></div>
            ))}
          </div>
          <h2 className="mt-10 mb-4 text-2xl">Needs attention</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {tiles.map(([label, k, to]) => (
              <Link key={k} to={`/admin/${to}`} className={`group flex items-center justify-between rounded-2xl border p-5 transition hover:-translate-y-0.5 ${d[k] ? (k === "failed" ? "border-bad/30 bg-bad/5" : "border-gold/30 bg-gold-light/30") : "border-parchment bg-white"}`}>
                <span><span className={`block font-serif text-4xl ${d[k] ? (k === "failed" ? "text-bad" : "text-gold-dark") : "text-brown"}`}>{d[k]}</span><span className="text-sm text-muted">{label}</span></span>
                <ArrowRight size={18} className="text-muted transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </>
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
        <Card className="mb-6">
          <h2 className="mb-4 text-2xl">{editing.slug ? `Edit ${editing.name}` : "New monument"}</h2>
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
              <td className="text-right"><Button variant="ghost" className="py-1.5" onClick={async () => setEditing((await api.get(`/monuments/${m.slug}/`)).data)}>Edit</Button></td>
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
        <ul className="mt-4 space-y-4">{rows.map((x) => (
          <Card key={x.id}>
            <div className="flex flex-wrap gap-2"><Badge>{x.source_section_kind}</Badge><Badge tone="info">{x.origin}</Badge></div>
            <p className="mt-3 text-lg font-medium text-brown">{x.text}</p>
            <ol className="mt-2 ml-5 list-[upper-alpha] space-y-1 text-sm">{x.choices.map((c, i) => <li key={i} className={i === x.correct_index ? "font-semibold text-ok" : ""}>{c}</li>)}</ol>
            {x.explanation && <p className="mt-1 text-xs">{x.explanation}</p>}
            {x.status === "draft" && <div className="mt-4 flex gap-2 border-t border-parchment pt-4">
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
        <div className="grid gap-5 md:grid-cols-2">{rows.map((c) => {
          const f = form[c.id] || { monument: c.monument || "", reason: "" };
          const set = (k, v) => setForm({ ...form, [c.id]: { ...f, [k]: v } });
          return (
            <Card key={c.id} className="overflow-hidden p-0">
              <img src={c.photo_url} alt={c.description || "Contributed photo"} className="aspect-[4/3] w-full bg-cream object-contain" />
              <div className="p-5">
              <p className="text-sm"><b className="text-brown">{c.contributor_name || "Anonymous"}</b>, {c.licence || "no licence given"}<span className="block text-xs text-muted">{fmtDate(c.created_at)}</span></p>
              <p className="mt-2 text-sm text-brown-soft">{c.description}</p>
              <p className="mt-1 text-xs text-muted">{c.location_text} {c.gps_lat != null && `(GPS ${c.gps_lat.toFixed(4)}, ${c.gps_lon.toFixed(4)})`}</p>
              {c.suggested_monument_name && <Notice tone="info">GPS suggests: {c.suggested_monument_name} (suggestion only)</Notice>}
              <div className="mt-4 space-y-2 border-t border-parchment pt-4">
                <MonumentSelect value={f.monument} onChange={(v) => set("monument", v)} />
                <input className={inputCls} placeholder="Reason (required to reject)" value={f.reason} onChange={(e) => set("reason", e.target.value)} />
                <div className="flex gap-2">
                  <Button onClick={() => act.mutate({ url: `/contributions/${c.id}/moderate/`, data: { status: "approved", monument: f.monument || undefined, reason: f.reason } })}>Approve</Button>
                  <Button variant="danger" onClick={() => act.mutate({ url: `/contributions/${c.id}/moderate/`, data: { status: "rejected", reason: f.reason } })}>Reject</Button>
                </div>
              </div>
              {c.history?.length > 0 && <ul className="mt-2 text-xs text-muted">{c.history.map((h, i) => <li key={i}>{h.from_status} → {h.to_status} {h.reason && `: ${h.reason}`} ({fmtDate(h.created_at)})</li>)}</ul>}
              </div>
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
      <Card className="mb-5"><h2 className="text-2xl">Reconstruction tools</h2>
        <Loadable q={tools}>{(d) => <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-xl bg-panel p-4 font-mono text-xs text-on-panel/85">{JSON.stringify(d, null, 2)}</pre>}</Loadable>
      </Card>
      <Card><h2 className="mb-2 text-2xl">AI provider</h2>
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
              <td><select aria-label={`Role for ${u.username}`} value={u.role} onChange={(e) => act.mutate({ method: "patch", url: `/admin/users/${u.id}/`, data: { role: e.target.value } })} className="rounded-lg border border-sand bg-white px-2 py-1 capitalize">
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
    <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 md:flex-row">
      <nav aria-label="Admin" className="md:sticky md:top-24 md:w-56 md:shrink-0 md:self-start">
        <div className="flex gap-6 overflow-x-auto pb-2 md:flex-col md:overflow-visible md:pb-0">
          {NAV.map(([group, items]) => (
            <div key={group} className="shrink-0">
              <p className="mb-1 px-3 text-xs font-medium text-muted">{group}</p>
              <ul className="flex gap-1 md:flex-col">
                {items.map(([to, label, Icon]) => (
                  <li key={to}>
                    <NavLink end to={`/admin/${to}`} className={({ isActive }) => `flex items-center gap-2.5 whitespace-nowrap rounded-full px-3 py-2 text-sm transition ${isActive ? "bg-panel font-medium text-on-panel" : "text-brown-soft hover:bg-cream"}`}>
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <main className="admin-main min-w-0 flex-1">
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

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, Award, Download, Heart } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { Button, EmptyState, ErrorState, Skeleton, fmtDate } from "../components/ui";

async function downloadPdf(path, name) {
  const r = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function Stat({ value, label }) {
  return (
    <div className="px-5 py-4">
      <p className="font-serif text-4xl text-on-panel">{value}</p>
      <p className="mt-1 text-sm text-on-panel/65">{label}</p>
    </div>
  );
}

export default function Dashboard() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api.get("/learning/dashboard/").then((r) => r.data) });
  if (q.isLoading) return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
  );
  if (q.isError) return <div className="mx-auto max-w-6xl px-4 py-10"><ErrorState error={errorMessage(q.error)} onRetry={q.refetch} /></div>;
  const d = q.data;
  const sectionsRead = d.progress.reduce((n, p) => n + p.completed_sections, 0);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl md:text-5xl">My learning</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadPdf("/reports/study.pdf", "study-report.pdf")}><Download size={16} /> Study report</Button>
          <Button variant="outline" onClick={() => downloadPdf("/reports/passport.pdf", "heritage-passport.pdf")}><Download size={16} /> Heritage passport</Button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 divide-on-panel/10 overflow-hidden rounded-2xl bg-panel md:grid-cols-4 md:divide-x">
        <Stat value={d.saved_monuments.length} label="Saved monuments" />
        <Stat value={sectionsRead} label="Sections read" />
        <Stat value={d.quiz_history.length} label="Quizzes taken" />
        <Stat value={d.achievements.length} label="Achievements" />
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_340px]">
        <div className="space-y-12">
          <section aria-labelledby="progress-h">
            <h2 id="progress-h" className="text-3xl">Progress</h2>
            <p className="mt-1 text-sm text-muted">Counted only over verified, published sections.</p>
            {d.progress.length ? (
              <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                {d.progress.map((p) => {
                  const pct = p.verified_sections ? Math.round((100 * p.completed_sections) / p.verified_sections) : 0;
                  return (
                    <li key={p.slug}>
                      <Link to={`/monuments/${p.slug}`} className="group block rounded-2xl border border-parchment bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(29,34,38,.45)]">
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-serif text-xl text-brown transition group-hover:text-gold-dark">{p.monument}</span>
                          <span className="font-serif text-2xl text-gold">{pct}%</span>
                        </div>
                        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-cream" role="progressbar" aria-valuemin={0} aria-valuemax={p.verified_sections} aria-valuenow={p.completed_sections}>
                          <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-2 text-xs text-muted">{p.completed_sections} of {p.verified_sections} sections</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <div className="mt-5"><EmptyState title="Nothing completed yet">Open a monument and mark its verified sections as read.</EmptyState></div>}
          </section>

          <section aria-labelledby="quiz-h">
            <h2 id="quiz-h" className="text-3xl">Quiz history</h2>
            {d.quiz_history.length ? (
              <ul className="mt-4 divide-y divide-parchment">
                {d.quiz_history.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-4 py-3">
                    <span>
                      <span className="block font-medium text-brown">{a.monument}</span>
                      <span className="text-xs text-muted">{fmtDate(a.at)}</span>
                    </span>
                    <span className={`rounded-full px-3 py-1 text-sm font-medium ${a.score === a.total ? "bg-ok/10 text-ok" : "bg-cream text-brown"}`}>{a.score}/{a.total}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">No quiz attempts yet. Each monument page has a short quiz at the end.</p>}
          </section>
        </div>

        <aside className="space-y-10">
          <section aria-labelledby="saved-h">
            <h2 id="saved-h" className="flex items-center gap-2 text-2xl"><Heart size={18} className="text-gold" aria-hidden="true" /> Saved</h2>
            {d.saved_monuments.length ? (
              <ul className="mt-3 divide-y divide-parchment">
                {d.saved_monuments.map((s) => (
                  <li key={s.monument__slug}>
                    <Link className="group flex items-center justify-between py-3 text-brown hover:text-gold-dark" to={`/monuments/${s.monument__slug}`}>
                      {s.monument__name}<ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">No saved monuments yet. Use the Save button on a monument page.</p>}
          </section>
          <section aria-labelledby="ach-h">
            <h2 id="ach-h" className="flex items-center gap-2 text-2xl"><Award size={18} className="text-gold" aria-hidden="true" /> Achievements</h2>
            {d.achievements.length ? (
              <ul className="mt-3 space-y-2">
                {d.achievements.map((a) => (
                  <li key={a.code} className="flex items-center gap-3 rounded-xl border border-parchment bg-white p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-light text-gold-dark"><Award size={18} aria-hidden="true" /></span>
                    <span><b className="block text-sm text-brown">{a.title}</b><span className="text-xs text-muted">{fmtDate(a.earned_at)}</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">No achievements earned yet.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

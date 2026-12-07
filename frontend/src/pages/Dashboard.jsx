import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Award, Download, Heart } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { Card, EmptyState, ErrorState, Skeleton, fmtDate } from "../components/ui";

async function downloadPdf(path, name) {
  const r = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function Dashboard() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api.get("/learning/dashboard/").then((r) => r.data) });
  if (q.isLoading) return <div className="mx-auto max-w-5xl p-6"><Skeleton className="h-64" /></div>;
  if (q.isError) return <div className="mx-auto max-w-5xl p-6"><ErrorState error={errorMessage(q.error)} onRetry={q.refetch} /></div>;
  const d = q.data;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-4xl">My learning</h1>
        <div className="flex gap-2">
          <button className="flex items-center gap-1 rounded-md border border-sand px-3 py-2 text-sm hover:bg-cream" onClick={() => downloadPdf("/reports/study.pdf", "study-report.pdf")}>
            <Download size={16} /> Study report (PDF)
          </button>
          <button className="flex items-center gap-1 rounded-md border border-sand px-3 py-2 text-sm hover:bg-cream" onClick={() => downloadPdf("/reports/passport.pdf", "heritage-passport.pdf")}>
            <Download size={16} /> Heritage passport (PDF)
          </button>
        </div>
      </div>
      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-2xl"><Heart size={18} /> Saved monuments</h2>
        {d.saved_monuments.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {d.saved_monuments.map((s) => <li key={s.monument__slug}><Link className="underline" to={`/monuments/${s.monument__slug}`}>{s.monument__name}</Link></li>)}
          </ul>
        ) : <p className="mt-2 text-sm text-muted">No saved monuments yet.</p>}
      </Card>
      <Card className="p-5">
        <h2 className="text-2xl">Progress</h2>
        <p className="text-xs text-muted">Counted only over verified, published sections.</p>
        {d.progress.length ? (
          <ul className="mt-3 space-y-3">
            {d.progress.map((p) => (
              <li key={p.slug}>
                <div className="flex justify-between text-sm"><Link className="underline" to={`/monuments/${p.slug}`}>{p.monument}</Link>
                  <span>{p.completed_sections} / {p.verified_sections} sections</span></div>
                <div className="mt-1 h-2 rounded bg-parchment" role="progressbar" aria-valuemin={0} aria-valuemax={p.verified_sections} aria-valuenow={p.completed_sections}>
                  <div className="h-2 rounded bg-gold" style={{ width: `${p.verified_sections ? (100 * p.completed_sections) / p.verified_sections : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="Nothing completed yet">Open a monument and mark its verified sections as read.</EmptyState>}
      </Card>
      <Card className="p-5">
        <h2 className="text-2xl">Quiz history</h2>
        {d.quiz_history.length ? (
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-muted"><th>Monument</th><th>Score</th><th>Date</th></tr></thead>
            <tbody>{d.quiz_history.map((a, i) => <tr key={i} className="border-t border-parchment"><td>{a.monument}</td><td>{a.score}/{a.total}</td><td>{fmtDate(a.at)}</td></tr>)}</tbody>
          </table>
        ) : <p className="mt-2 text-sm text-muted">No quiz attempts yet.</p>}
      </Card>
      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-2xl"><Award size={18} /> Achievements</h2>
        {d.achievements.length ? (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {d.achievements.map((a) => <li key={a.code} className="rounded border border-parchment p-2"><b>{a.title}</b><div className="text-xs text-muted">{fmtDate(a.earned_at)}</div></li>)}
          </ul>
        ) : <p className="mt-2 text-sm text-muted">No achievements earned yet.</p>}
      </Card>
    </div>
  );
}

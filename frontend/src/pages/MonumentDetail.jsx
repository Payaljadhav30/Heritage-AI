import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { Box, CheckCircle2, ExternalLink, Heart, MessageCircleQuestion } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Badge, Button, Card, EmptyState, ErrorState, Notice, Skeleton, StatusBadge, inputCls, useToast } from "../components/ui";
import { CAT } from "../components/MonumentCard";

export function SourceList({ sources }) {
  if (!sources?.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-xs text-muted">
      {sources.map((s) => (
        <li key={s.id}>
          {s.url ? <a className="inline-flex items-center gap-1 underline hover:text-gold-dark" href={s.url} target="_blank" rel="noreferrer noopener">
            {s.title} <ExternalLink size={11} aria-hidden="true" /></a> : s.title}
          {!s.retrieved_at && <span className="ml-1 italic">(not yet fetched / checked)</span>}
        </li>
      ))}
    </ul>
  );
}

function Sections({ slug, lang }) {
  const { isLearner } = useAuth();
  const toast = useToast();
  const q = useQuery({ queryKey: ["content", slug, lang], queryFn: () => api.get(`/monuments/${slug}/content/`, { params: { lang } }).then((r) => r.data) });
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: () => api.get("/learning/dashboard/").then((r) => r.data), enabled: isLearner });
  const qc = useQueryClient();
  const complete = useMutation({
    mutationFn: (id) => api.post("/learning/complete-section/", { section: id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["dashboard"] }); toast("Marked as read."); },
    onError: (e) => toast(errorMessage(e), "bad"),
  });
  if (q.isLoading) return <div className="space-y-3"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (q.isError) return <ErrorState error={errorMessage(q.error)} onRetry={q.refetch} />;
  const done = new Set(dash.data?.completed_section_ids || []);
  const available = q.data.sections.filter((s) => s.label !== "unavailable");
  return (
    <div className="space-y-4">
      {q.data.sections.map((s) => (
        <Card key={s.kind} className={s.label === "unavailable" ? "opacity-70" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-2xl">{s.kind_display}</h3>
            <StatusBadge status={s.label} />
          </div>
          {s.notices?.map((n) => <div key={n} className="mt-2"><Notice>{n}</Notice></div>)}
          <p className="mt-3 whitespace-pre-line leading-relaxed">{s.display_body}</p>
          <SourceList sources={s.sources} />
          {isLearner && s.id && s.label === "verified" && (
            done.has(s.id) ? <p className="mt-3 inline-flex items-center gap-1 text-sm text-ok"><CheckCircle2 size={16} /> Read</p> :
              <Button variant="ghost" className="mt-2" onClick={() => complete.mutate(s.id)}>Mark as read</Button>
          )}
        </Card>
      ))}
      {available.length === 0 && <Notice tone="info">No content sections have been written for this monument yet.</Notice>}
      <Card>
        <h3 className="text-2xl">References</h3>
        <SourceList sources={q.data.references} />
        {!q.data.references.length && <p className="text-sm text-muted">No references recorded.</p>}
      </Card>
    </div>
  );
}

export function AskBox({ slug, hotspot }) {
  const [question, setQuestion] = useState("");
  const ask = useMutation({ mutationFn: () => api.post(`/monuments/${slug}/ask/`, { question, hotspot }).then((r) => r.data) });
  return (
    <div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (question.trim()) ask.mutate(); }}>
        <label className="sr-only" htmlFor={`ask-${hotspot || "m"}`}>Question</label>
        <input id={`ask-${hotspot || "m"}`} className={inputCls} placeholder="e.g. When was it built?" value={question} maxLength={500}
          onChange={(e) => setQuestion(e.target.value)} />
        <Button type="submit" disabled={ask.isPending}>{ask.isPending ? "…" : "Ask"}</Button>
      </form>
      <p className="mt-1 text-xs text-muted">Answers use administrator-verified content only. No speculation.</p>
      {ask.isError && <div className="mt-3"><Notice tone="bad">{errorMessage(ask.error)}</Notice></div>}
      {ask.data && (
        <div className="mt-3 rounded-lg border border-parchment bg-cream/50 p-3 text-sm" aria-live="polite">
          <p>{ask.data.answer}</p>
          {!ask.data.ai?.enabled && ask.data.answered && <p className="mt-1 text-xs text-muted">AI disabled — showing verified extracts.</p>}
          {ask.data.citations?.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-muted">
              {ask.data.citations.map((c) => <li key={c.id}><b>{c.section}:</b> “{c.text}”</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Quiz({ slug }) {
  const toast = useToast();
  const [answers, setAnswers] = useState({});
  const q = useQuery({ queryKey: ["quiz", slug], queryFn: () => api.get(`/monuments/${slug}/quiz/`).then((r) => r.data) });
  const submit = useMutation({
    mutationFn: () => api.post(`/monuments/${slug}/quiz/attempts/`, { answers }).then((r) => r.data),
    onError: (e) => toast(errorMessage(e), "bad"),
  });
  if (q.isLoading) return <Skeleton className="h-20" />;
  if (q.isError) return <ErrorState error={errorMessage(q.error)} />;
  if (!q.data.questions.length) return <p className="text-sm text-muted">No approved quiz questions yet.</p>;
  const res = submit.data && Object.fromEntries(submit.data.results.map((r) => [r.question, r]));
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit.mutate(); }} className="space-y-4">
      {q.data.questions.map((qq, i) => (
        <fieldset key={qq.id} className="rounded-lg border border-parchment p-3">
          <legend className="px-1 text-sm font-medium">{i + 1}. {qq.text} <span className="text-xs text-muted">({qq.source_section_kind})</span></legend>
          {qq.choices.map((c, ci) => (
            <label key={ci} className={`mt-1 flex items-center gap-2 rounded px-2 py-1 text-sm ${res ? (ci === res[qq.id].correct_index ? "bg-ok/10" : answers[qq.id] === ci ? "bg-bad/10" : "") : ""}`}>
              <input type="radio" name={`q${qq.id}`} checked={answers[qq.id] === ci} disabled={!!res}
                onChange={() => setAnswers({ ...answers, [qq.id]: ci })} /> {c}
            </label>
          ))}
          {res?.[qq.id]?.explanation && <p className="mt-1 text-xs text-muted">{res[qq.id].explanation}</p>}
        </fieldset>
      ))}
      {res ? <p className="font-medium">Score: {submit.data.score}/{submit.data.total}</p> :
        <Button type="submit" disabled={submit.isPending}>Submit answers</Button>}
    </form>
  );
}

export default function MonumentDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const { isLearner } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ["monument", slug], queryFn: () => api.get(`/monuments/${slug}/`).then((r) => r.data) });
  const models = useQuery({ queryKey: ["models", slug], queryFn: () => api.get("/models/", { params: { monument_slug: slug } }).then((r) => r.data) });
  const favs = useQuery({ queryKey: ["favourites"], queryFn: () => api.get("/learning/favourites/").then((r) => r.data), enabled: isLearner });
  const saved = favs.data?.some((f) => f.slug === slug);
  const fav = useMutation({
    mutationFn: () => saved ? api.delete("/learning/favourites/", { data: { monument: slug } }) : api.post("/learning/favourites/", { monument: slug }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["favourites"] }),
    onError: (e) => toast(errorMessage(e), "bad"),
  });
  const lang = ["hi", "mr"].includes(i18n.language) ? i18n.language : "en";

  if (m.isLoading) return <div className="mx-auto max-w-5xl space-y-4 px-4 py-10"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64" /></div>;
  if (m.isError) return <div className="mx-auto max-w-5xl px-4 py-10"><ErrorState error={m.error?.response?.status === 404 ? "Monument not found." : errorMessage(m.error)} /></div>;
  const d = m.data;
  const img = d.images?.[0];
  const published = models.data?.results || [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <nav className="text-sm text-muted" aria-label="Breadcrumb"><Link to="/explore" className="underline">Explore</Link> / {d.name}</nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-5xl">{d.name}</h1>
          <p className="mt-1 text-muted">{[d.district, d.state].filter(Boolean).join(", ")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{CAT[d.category]}</Badge>
            {d.unesco_year && <Badge tone="gold">UNESCO World Heritage {d.unesco_year}</Badge>}
            {d.period && <Badge>{d.period}</Badge>}
          </div>
        </div>
        {isLearner && (
          <Button variant={saved ? "gold" : "outline"} onClick={() => fav.mutate()} aria-pressed={!!saved}>
            <Heart size={16} fill={saved ? "currentColor" : "none"} /> {saved ? t("monument.saved") : t("monument.save")}
          </Button>
        )}
      </div>
      {d.is_demo_data && <div className="mt-4"><Notice>{t("common.demoData")}</Notice></div>}
      {img && (
        <figure className="mt-6 overflow-hidden rounded-xl border border-parchment">
          <img src={img.url} alt={img.caption || d.name} className="max-h-[420px] w-full object-cover" />
          <figcaption className="bg-cream px-3 py-2 text-xs text-muted">
            {img.caption} Photo: {img.creator}, <a className="underline" href={img.licence_url || img.source_url} target="_blank" rel="noreferrer">{img.licence_name}</a> · <a className="underline" href={img.source_url} target="_blank" rel="noreferrer">source</a>
          </figcaption>
        </figure>
      )}
      {d.summary && <p className="mt-6 text-lg leading-relaxed">{d.summary}</p>}

      <section className="mt-10" aria-labelledby="models-h">
        <h2 id="models-h" className="text-3xl">3D models</h2>
        {models.isLoading ? <Skeleton className="mt-3 h-16" /> : published.length === 0 ? (
          <div className="mt-3"><EmptyState title={t("monument.noModel")} icon={Box} /></div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {published.map((mv) => (
              <Card key={mv.id}>
                <p className="font-serif text-xl">{mv.label}</p>
                <p className="mt-1 text-xs text-muted">{mv.provenance_text}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {mv.origin === "demo_sample" && <Badge tone="warn">Demo sample model</Badge>}
                  {mv.kind === "point_cloud" && <Badge tone="info">Point cloud</Badge>}
                  <Badge>{mv.hotspot_count} hotspot(s)</Badge>
                </div>
                <Link to={`/viewer/${mv.id}`} className="mt-3 inline-flex items-center gap-2 rounded-md bg-brown px-4 py-2 text-sm text-ivory">
                  <Box size={16} /> {t("monument.view3d")}
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10" aria-labelledby="learn-h">
        <h2 id="learn-h" className="mb-4 text-3xl">Learn</h2>
        <Sections slug={slug} lang={lang} />
      </section>

      <section className="mt-10" aria-labelledby="ask-h">
        <h2 id="ask-h" className="mb-3 flex items-center gap-2 text-3xl"><MessageCircleQuestion className="text-gold" aria-hidden="true" /> {t("monument.ask")}</h2>
        <Card><AskBox slug={slug} /></Card>
      </section>

      {isLearner && (
        <section className="mt-10" aria-labelledby="quiz-h">
          <h2 id="quiz-h" className="mb-3 text-3xl">Quiz</h2>
          <Card><Quiz slug={slug} /></Card>
        </section>
      )}
    </div>
  );
}

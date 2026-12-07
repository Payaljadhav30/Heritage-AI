import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Box, CheckCircle2, ExternalLink, Heart, MapPin, MessageCircleQuestion } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Badge, Button, ErrorState, Notice, Skeleton, StatusBadge, inputCls, useToast } from "../components/ui";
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
    <div className="divide-y divide-parchment">
      {q.data.sections.map((s) => (
        <article key={s.kind} className={`py-7 first:pt-0 ${s.label === "unavailable" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-2xl">{s.kind_display}</h3>
            <StatusBadge status={s.label} />
          </div>
          {s.notices?.map((n) => <div key={n} className="mt-2"><Notice>{n}</Notice></div>)}
          <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[17px] leading-relaxed text-brown-soft">{s.display_body}</p>
          <SourceList sources={s.sources} />
          {isLearner && s.id && s.label === "verified" && (
            done.has(s.id) ? <p className="mt-3 inline-flex items-center gap-1 text-sm text-ok"><CheckCircle2 size={16} /> Read</p> :
              <Button variant="ghost" className="mt-2" onClick={() => complete.mutate(s.id)}>Mark as read</Button>
          )}
        </article>
      ))}
      {available.length === 0 && <div className="py-6"><Notice tone="info">No content sections have been written for this monument yet.</Notice></div>}
      <section className="py-7">
        <h3 className="text-xl">References</h3>
        <SourceList sources={q.data.references} />
        {!q.data.references.length && <p className="mt-1 text-sm text-muted">No references recorded.</p>}
      </section>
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
        <Button type="submit" disabled={ask.isPending}>{ask.isPending ? "Asking" : "Ask"}</Button>
      </form>
      <p className="mt-1 text-xs text-muted">Answers use administrator-verified content only. No speculation.</p>
      {ask.isError && <div className="mt-3"><Notice tone="bad">{errorMessage(ask.error)}</Notice></div>}
      {ask.data && (
        <div className="mt-3 rounded-xl border-l-4 border-gold bg-cream/60 p-4 text-sm leading-relaxed" aria-live="polite">
          <p>{ask.data.answer}</p>
          {!ask.data.ai?.enabled && ask.data.answered && <p className="mt-1 text-xs text-muted">AI disabled, showing verified extracts.</p>}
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
        <fieldset key={qq.id} className="rounded-xl border border-parchment bg-white p-4">
          <legend className="px-1 text-sm font-medium">{i + 1}. {qq.text} <span className="text-xs text-muted">({qq.source_section_kind})</span></legend>
          {qq.choices.map((c, ci) => (
            <label key={ci} className={`mt-1 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm transition hover:bg-cream ${res ? (ci === res[qq.id].correct_index ? "bg-ok/10" : answers[qq.id] === ci ? "bg-bad/10" : "") : ""}`}>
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

  if (m.isLoading) return <div className="mx-auto max-w-6xl space-y-4 px-4 py-10"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-72" /></div>;
  if (m.isError) return <div className="mx-auto max-w-6xl px-4 py-10"><ErrorState error={m.error?.response?.status === 404 ? "Monument not found." : errorMessage(m.error)} /></div>;
  const d = m.data;
  const img = d.images?.[0];
  const published = models.data?.results || [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:py-10">
      <nav className="flex items-center gap-1 text-sm text-muted" aria-label="Breadcrumb">
        <Link to="/explore" className="inline-flex items-center gap-1 hover:text-gold-dark"><ArrowLeft size={14} aria-hidden="true" /> Explore</Link>
        <span aria-hidden="true">/</span><span className="text-brown">{d.name}</span>
      </nav>

      <header className="rise mt-5 grid items-stretch gap-8 md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-center">
          <h1 className="text-4xl leading-[1.1] md:text-6xl">{d.name}</h1>
          <p className="mt-3 inline-flex items-center gap-1.5 text-muted"><MapPin size={16} aria-hidden="true" />{[d.district, d.state].filter(Boolean).join(", ")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge>{CAT[d.category]}</Badge>
            {d.unesco_year && <Badge tone="gold">UNESCO World Heritage {d.unesco_year}</Badge>}
            {d.period && <Badge>{d.period}</Badge>}
          </div>
          {d.summary && <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-brown-soft">{d.summary}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {published[0] && (
              <Link to={`/viewer/${published[0].id}`} className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 font-medium text-on-panel transition hover:brightness-110 active:scale-[0.98]">
                <Box size={18} aria-hidden="true" /> {t("monument.view3d")}
              </Link>
            )}
            {isLearner && (
              <Button variant={saved ? "gold" : "outline"} className="py-3" onClick={() => fav.mutate()} aria-pressed={!!saved}>
                <Heart size={16} fill={saved ? "currentColor" : "none"} /> {saved ? t("monument.saved") : t("monument.save")}
              </Button>
            )}
          </div>
        </div>
        {img ? (
          <figure className="overflow-hidden rounded-2xl border border-parchment bg-white">
            <img src={img.url} alt={img.caption || d.name} className="aspect-[4/3] w-full object-cover" />
            <figcaption className="px-4 py-2 text-xs text-muted">
              {img.caption} Photo: {img.creator}, <a className="underline" href={img.licence_url || img.source_url} target="_blank" rel="noreferrer">{img.licence_name}</a>, <a className="underline" href={img.source_url} target="_blank" rel="noreferrer">source</a>
            </figcaption>
          </figure>
        ) : (
          <div className="lattice flex aspect-[4/3] items-center justify-center rounded-2xl border border-parchment" title="No openly licensed image yet">
            <span className="font-serif text-[9rem] leading-none text-gold/70" aria-hidden="true">{d.name?.[0]}</span>
          </div>
        )}
      </header>
      {d.is_demo_data && <div className="mt-6"><Notice>{t("common.demoData")}</Notice></div>}

      <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="learn-h">
          <h2 id="learn-h" className="mb-6 text-3xl md:text-4xl">Learn</h2>
          <Sections slug={slug} lang={lang} />
          {isLearner && (
            <section className="mt-10" aria-labelledby="quiz-h">
              <h2 id="quiz-h" className="mb-4 text-3xl">Quiz</h2>
              <Quiz slug={slug} />
            </section>
          )}
        </section>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <section aria-labelledby="models-h" className="rounded-2xl bg-panel p-6 text-on-panel">
            <h2 id="models-h" className="text-2xl text-on-panel">3D models</h2>
            {models.isLoading ? <div className="mt-4 h-16 rounded bg-on-panel/10" /> : published.length === 0 ? (
              <p className="mt-3 text-sm text-on-panel/70">{t("monument.noModel")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-on-panel/10">
                {published.map((mv) => (
                  <li key={mv.id}>
                    <Link to={`/viewer/${mv.id}`} className="group flex items-center justify-between gap-3 py-3">
                      <span className="min-w-0">
                        <span className="block font-serif text-lg">{mv.label}</span>
                        <span className="text-xs text-on-panel/60">
                          {[mv.kind === "point_cloud" && "Point cloud", `${mv.hotspot_count} hotspot(s)`, mv.origin === "demo_sample" && "Demo sample"].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <ArrowRight size={18} className="shrink-0 text-accent-soft transition group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="ask-h" className="rounded-2xl border border-parchment bg-white p-6">
            <h2 id="ask-h" className="mb-3 flex items-center gap-2 text-2xl"><MessageCircleQuestion className="text-gold" size={22} aria-hidden="true" /> {t("monument.ask")}</h2>
            <AskBox slug={slug} />
          </section>
        </aside>
      </div>
    </div>
  );
}

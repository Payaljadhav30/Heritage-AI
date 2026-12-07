import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import { api } from "../api/client";
import MonumentCard, { CAT } from "../components/MonumentCard";
import { CardSkeletons, EmptyState, ErrorState, Pagination, inputCls } from "../components/ui";

const STATES = ["Maharashtra", "Odisha", "Karnataka", "Rajasthan", "Tamil Nadu", "Uttar Pradesh", "Madhya Pradesh", "Gujarat", "Delhi"];

export default function Explore() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") || "");
  const page = Number(params.get("page") || 1);
  const category = params.get("category") || "";
  const state = params.get("state") || "";

  useEffect(() => {
    const id = setTimeout(() => {
      if ((params.get("search") || "") !== search) update({ search, page: 1 });
    }, 350);
    return () => clearTimeout(id);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  function update(next) {
    const p = Object.fromEntries(params.entries());
    Object.entries(next).forEach(([k, v]) => (v ? (p[k] = String(v)) : delete p[k]));
    setParams(p);
  }

  const q = useQuery({
    queryKey: ["monuments", { page, category, state, search: params.get("search") || "" }],
    queryFn: () => api.get("/monuments/", { params: { page, category: category || undefined, state: state || undefined,
      search: params.get("search") || undefined } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  const filtered = category || state || params.get("search");
  const chip = (active) => `rounded-full px-4 py-2 text-sm font-medium transition active:scale-[0.97] ${active ? "bg-panel text-on-panel" : "bg-white text-brown-soft ring-1 ring-parchment hover:ring-brown/40"}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl md:text-5xl">{t("explore.title")}</h1>
        {q.data && <p className="text-sm text-muted" aria-live="polite">{q.data.count} monument{q.data.count === 1 ? "" : "s"}</p>}
      </div>
      <form className="mt-8 grid gap-3 md:grid-cols-[1fr_220px]" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="relative">
          <span className="sr-only">{t("explore.search")}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} aria-hidden="true" />
          <input className={`${inputCls} rounded-full py-3 pl-11`} placeholder={t("explore.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select aria-label="State" className={`${inputCls} rounded-full py-3`} value={state} onChange={(e) => update({ state: e.target.value, page: 1 })}>
          <option value="">{t("explore.allStates")}</option>
          {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Category">
        <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => update({ category: "", page: 1 })}>{t("explore.allCategories")}</button>
        {Object.entries(CAT).map(([k, v]) => (
          <button key={k} type="button" className={chip(category === k)} aria-pressed={category === k} onClick={() => update({ category: k, page: 1 })}>{v}</button>
        ))}
        {filtered && (
          <button type="button" className="ml-auto inline-flex items-center gap-1 text-sm text-gold-dark hover:underline"
            onClick={() => { setSearch(""); setParams({}); }}><X size={14} aria-hidden="true" /> Clear filters</button>
        )}
      </div>
      <div className="mt-10">
        {q.isLoading ? <CardSkeletons /> : q.isError ? <ErrorState error="Could not load monuments." onRetry={q.refetch} /> :
          q.data.results.length === 0 ? <EmptyState title={t("explore.empty")} icon={Search}>Try a different name, or clear the filters.</EmptyState> : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {q.data.results.map((m) => <MonumentCard key={m.id} m={m} />)}
              </div>
              <Pagination page={page} count={q.data.count} onChange={(p) => update({ page: p })} />
            </>
          )}
      </div>
    </div>
  );
}

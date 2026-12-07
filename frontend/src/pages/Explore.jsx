import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-4xl">{t("explore.title")}</h1>
      <form className="mt-6 grid gap-3 md:grid-cols-[1fr_200px_200px]" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="relative">
          <span className="sr-only">{t("explore.search")}</span>
          <Search className="pointer-events-none absolute left-3 top-2.5 text-muted" size={18} aria-hidden="true" />
          <input className={`${inputCls} pl-10`} placeholder={t("explore.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select aria-label="Category" className={inputCls} value={category} onChange={(e) => update({ category: e.target.value, page: 1 })}>
          <option value="">{t("explore.allCategories")}</option>
          {Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="State" className={inputCls} value={state} onChange={(e) => update({ state: e.target.value, page: 1 })}>
          <option value="">{t("explore.allStates")}</option>
          {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </form>
      <div className="mt-8">
        {q.isLoading ? <CardSkeletons /> : q.isError ? <ErrorState error="Could not load monuments." onRetry={q.refetch} /> :
          q.data.results.length === 0 ? <EmptyState title={t("explore.empty")} /> : (
            <>
              <p className="mb-4 text-sm text-muted" aria-live="polite">{q.data.count} monument(s)</p>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {q.data.results.map((m) => <MonumentCard key={m.id} m={m} />)}
              </div>
              <Pagination page={page} count={q.data.count} onChange={(p) => update({ page: p })} />
            </>
          )}
      </div>
    </div>
  );
}

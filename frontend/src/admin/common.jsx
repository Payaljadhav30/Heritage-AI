import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { ErrorState, Skeleton, useToast } from "../components/ui";

export const list = (path, params) => api.get(path, { params: { page_size: 100, ...params } }).then((r) => r.data.results ?? r.data);

export function useList(key, path, params, opts) {
  return useQuery({ queryKey: [key, params], queryFn: () => list(path, params), ...opts });
}

/** POST/PATCH/DELETE helper that toasts the real server message and refreshes the given query keys. */
export function useAct(keys = [], success = "Saved.") {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ method = "post", url, data }) => api({ method, url, data }).then((r) => r.data),
    onSuccess: () => { keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })); if (success) toast(success); },
    onError: (e) => toast(errorMessage(e), "bad"),
  });
}

export function Loadable({ q, children }) {
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (q.isError) return <ErrorState error={errorMessage(q.error)} onRetry={q.refetch} />;
  return children(q.data);
}

export function MonumentSelect({ value, onChange, allowEmpty = true, id }) {
  const q = useList("monuments-admin", "/monuments/");
  return (
    <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-sand bg-white px-3 py-2 text-sm focus:border-gold focus:ring-2 focus:ring-gold/20 focus:outline-none">
      {allowEmpty && <option value="">All monuments</option>}
      {q.data?.map((m) => <option key={m.id} value={m.id}>{m.name}{m.status === "draft" ? " (draft)" : ""}</option>)}
    </select>
  );
}

export const H1 = ({ children, right }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-parchment pb-4"><h1 className="text-3xl md:text-4xl">{children}</h1>{right}</div>
);

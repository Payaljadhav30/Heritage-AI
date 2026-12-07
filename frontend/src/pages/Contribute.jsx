import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ImagePlus, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { Badge, Button, Field, Notice, Skeleton, StatusBadge, fmtDate, inputCls, useToast } from "../components/ui";

export default function Contribute() {
  const toast = useToast();
  const qc = useQueryClient();
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState(null);
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm();
  const photo = watch("photo");
  useEffect(() => {
    const f = photo?.[0];
    if (!f) { setPreview(null); return; }
    const url = URL.createObjectURL(f);
    setPreview({ url, name: f.name });
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const monuments = useQuery({ queryKey: ["monuments-all"], queryFn: () => api.get("/monuments/", { params: { page_size: 100 } }).then((r) => r.data.results) });
  const mine = useQuery({ queryKey: ["my-contributions"], queryFn: () => api.get("/contributions/").then((r) => r.data.results) });
  const send = useMutation({
    mutationFn: (v) => {
      const fd = new FormData();
      fd.append("photo", v.photo[0]);
      ["contributor_name", "location_text", "description", "licence"].forEach((k) => fd.append(k, v[k] || ""));
      if (v.monument) fd.append("monument", v.monument);
      fd.append("consent_given", v.consent_given ? "true" : "false");
      return api.post("/contributions/", fd).then((r) => r.data);
    },
    onSuccess: (d) => { setResult(d); reset(); qc.invalidateQueries({ queryKey: ["my-contributions"] }); toast("Submitted for moderation."); },
    onError: (e) => toast(errorMessage(e), "bad"),
  });
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <h1 className="text-4xl md:text-5xl">Contribute a photo</h1>
      <p className="mt-3 max-w-[60ch] text-lg text-muted">Your photos help build better 3D reconstructions. Clear, overlapping shots from many angles work best.</p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <form onSubmit={handleSubmit((v) => send.mutate(v))} className="space-y-6" noValidate>
          <div>
            <span className="mb-2 block text-sm font-medium text-brown">Photo (JPEG, PNG or WebP)</span>
            <label className={`group relative flex aspect-[16/9] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition focus-within:border-gold ${errors.photo ? "border-bad bg-bad/5" : "border-sand bg-white hover:border-gold hover:bg-gold-light/20"}`}>
              {preview ? (
                <>
                  <img src={preview.url} alt="Selected photo preview" className="absolute inset-0 h-full w-full object-cover" />
                  <span className="absolute bottom-3 left-3 max-w-[80%] truncate rounded-full bg-white/90 px-3 py-1 text-xs text-brown">{preview.name}, click to change</span>
                </>
              ) : (
                <>
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gold-light text-gold-dark transition group-hover:scale-105"><ImagePlus size={26} aria-hidden="true" /></span>
                  <span className="mt-3 font-medium text-brown">Choose a photo</span>
                  <span className="text-sm text-muted">or drop it here</span>
                </>
              )}
              <input type="file" className="absolute inset-0 cursor-pointer opacity-0" accept="image/jpeg,image/png,image/webp" aria-label="Photo" {...register("photo", { required: true })} />
            </label>
            {errors.photo && <span className="mt-1 block text-xs text-bad" role="alert">Choose a photo.</span>}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Monument (optional)">
              <select className={inputCls} {...register("monument")}>
                <option value="">Not sure</option>
                {monuments.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Where was it taken?"><input className={inputCls} {...register("location_text")} /></Field>
            <Field label="Your name or credit line"><input className={inputCls} {...register("contributor_name")} /></Field>
            <Field label="Licence" hint="For example CC BY 4.0"><input className={inputCls} {...register("licence")} /></Field>
          </div>
          <Field label="Description"><textarea rows={3} className={inputCls} {...register("description")} /></Field>

          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition ${errors.consent_given ? "border-bad bg-bad/5" : "border-parchment bg-white hover:border-sand"}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-gold)]" {...register("consent_given", { required: true })} />
            <span className="text-brown-soft">I took this photo or have the right to share it, and I agree it may be reviewed and used in Sanskriti Vision under the licence above.</span>
          </label>
          {errors.consent_given && <p className="-mt-3 text-sm text-bad" role="alert">Consent is required.</p>}

          <Button type="submit" variant="gold" className="px-8 py-3" disabled={send.isPending}>{send.isPending ? "Uploading" : "Submit photo"}</Button>
          {result && (
            <Notice tone="ok">Received (status: {result.status}).
              {result.suggested_monument_name ? ` From the photo's GPS, it may be near ${result.suggested_monument_name}. A moderator will confirm.` : ""}</Notice>
          )}
        </form>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-panel p-6 text-on-panel">
            <ShieldCheck className="text-accent-soft" aria-hidden="true" />
            <h2 className="mt-3 text-xl text-on-panel">Reviewed before use</h2>
            <p className="mt-2 text-sm leading-relaxed text-on-panel/75">
              An administrator checks every contribution. GPS data in the photo only <em>suggests</em> a monument; it is never applied automatically.
            </p>
          </div>
          <section aria-labelledby="mine-h">
            <h2 id="mine-h" className="text-2xl">My contributions</h2>
            {mine.isLoading ? <Skeleton className="mt-3 h-20" /> : mine.data?.length ? (
              <ul className="mt-3 space-y-3">
                {mine.data.map((c) => (
                  <li key={c.id} className="flex gap-3 rounded-xl border border-parchment bg-white p-3">
                    {c.photo_url ? <img src={c.photo_url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
                      : <div className="lattice h-16 w-16 shrink-0 rounded-lg" />}
                    <div className="min-w-0 text-sm">
                      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={c.status} /><span className="text-xs text-muted">{fmtDate(c.created_at)}</span></div>
                      <p className="mt-1 truncate text-brown-soft">{c.description || <i className="text-muted">No description</i>}</p>
                      {c.history?.filter((h) => h.reason).map((h, i) => <p key={i} className="mt-1 text-xs"><Badge>{h.to_status}</Badge> {h.reason}</p>)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">Nothing submitted yet. Your uploads and their review status will appear here.</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}

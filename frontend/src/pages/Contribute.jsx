import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { api, errorMessage } from "../api/client";
import { Badge, Button, Card, Field, Notice, StatusBadge, fmtDate, inputCls, useToast } from "../components/ui";

export default function Contribute() {
  const toast = useToast();
  const qc = useQueryClient();
  const [result, setResult] = useState(null);
  const { register, handleSubmit, reset, formState: { errors } } = useForm();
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
    onError: (e) => toast(errorMessage(e), "error"),
  });
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-4xl">Contribute a photo</h1>
      <Notice tone="info">Every contribution is reviewed by an administrator before it is used. GPS data in the photo only <em>suggests</em> a monument; it is never applied automatically.</Notice>
      <Card className="p-5">
        <form onSubmit={handleSubmit((v) => send.mutate(v))} className="space-y-4" noValidate>
          <Field label="Photo (JPEG/PNG/WebP)" error={errors.photo && "Choose a photo."}>
            <input type="file" className="block w-full text-sm text-muted file:mr-4 file:rounded-full file:border-0 file:bg-brown file:px-4 file:py-2 file:text-sm file:font-medium file:text-ivory hover:file:bg-brown-soft" accept="image/jpeg,image/png,image/webp" {...register("photo", { required: true })} />
          </Field>
          <Field label="Monument (optional)">
            <select className={inputCls} {...register("monument")}>
              <option value="">Not sure</option>
              {monuments.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Your name or credit line"><input className={inputCls} {...register("contributor_name")} /></Field>
          <Field label="Where was it taken?"><input className={inputCls} {...register("location_text")} /></Field>
          <Field label="Description"><textarea rows={3} className={inputCls} {...register("description")} /></Field>
          <Field label="Licence" hint="e.g. CC BY 4.0"><input className={inputCls} {...register("licence")} /></Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" {...register("consent_given", { required: true })} />
            <span>I took this photo or have the right to share it, and I agree it may be reviewed and used in Heritage AI under the licence above.</span>
          </label>
          {errors.consent_given && <p className="text-sm text-bad">Consent is required.</p>}
          <Button type="submit" disabled={send.isPending}>{send.isPending ? "Uploading…" : "Submit"}</Button>
        </form>
        {result && (
          <div className="mt-4"><Notice tone="ok">Received (status: {result.status}).
            {result.suggested_monument_name ? ` From the photo's GPS, it may be near ${result.suggested_monument_name}; a moderator will confirm.` : ""}</Notice></div>
        )}
      </Card>
      <Card className="p-5">
        <h2 className="text-2xl">My contributions</h2>
        {mine.data?.length ? (
          <ul className="mt-2 space-y-3">
            {mine.data.map((c) => (
              <li key={c.id} className="flex gap-3 border-t border-parchment pt-3">
                {c.photo_url && <img src={c.photo_url} alt="" className="h-16 w-16 rounded object-cover" />}
                <div className="text-sm">
                  <StatusBadge status={c.status} /> <span className="text-muted">{fmtDate(c.created_at)}</span>
                  <p>{c.description || <i className="text-muted">No description</i>}</p>
                  {c.history?.filter((h) => h.reason).map((h, i) => <p key={i} className="text-xs"><Badge>{h.to_status}</Badge> {h.reason}</p>)}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-muted">None yet.</p>}
      </Card>
    </div>
  );
}

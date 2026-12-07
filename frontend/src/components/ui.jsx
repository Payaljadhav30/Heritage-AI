import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, X } from "lucide-react";

export function Button({ variant = "primary", className = "", ...props }) {
  const styles = {
    primary: "bg-panel text-on-panel hover:bg-panel/90",
    gold: "bg-gold text-on-panel hover:brightness-110",
    outline: "border border-brown text-brown hover:bg-cream",
    ghost: "text-brown hover:bg-cream",
    danger: "bg-bad text-on-panel hover:opacity-90",
  }[variant];
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  );
}

export function Card({ className = "", ...props }) {
  return <div className={`rounded-2xl border border-parchment bg-white p-6 ${className}`} {...props} />;
}

const BADGE = {
  ok: "bg-ok/10 text-ok border-ok/30",
  warn: "bg-warn/10 text-warn border-warn/30",
  bad: "bg-bad/10 text-bad border-bad/30",
  info: "bg-info/10 text-info border-info/30",
  neutral: "bg-cream text-brown-soft border-parchment",
  gold: "bg-gold-light/50 text-gold-dark border-gold/40",
};

export function Badge({ tone = "neutral", children, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** Maps a real database status to a label + colour. Unknown statuses are shown verbatim. */
const STATUS = {
  draft: ["Draft", "neutral"], published: ["Published", "ok"], archived: ["Archived", "neutral"],
  photos_uploaded: ["Photos Uploaded", "info"], under_review: ["Under Review", "warn"],
  approved: ["Approved", "ok"], rejected: ["Rejected", "bad"], pending: ["Pending", "warn"],
  queued: ["Pending", "warn"], processing: ["Processing", "info"], running: ["Processing", "info"],
  completed: ["Completed", "ok"], succeeded: ["Completed", "ok"], failed: ["Failed", "bad"],
  cancelled: ["Cancelled", "neutral"], skipped: ["Skipped", "neutral"],
  verified: ["Verified", "ok"], source_backed: ["Source-backed", "info"], uncertain: ["Uncertain", "warn"],
  unavailable: ["Unavailable", "neutral"], needs_verification: ["Needs Verification", "warn"],
  good: ["Good", "ok"], acceptable: ["Acceptable", "info"], poor: ["Poor", "bad"],
  possible_duplicate: ["Possible duplicate", "warn"], needs_review: ["Needs review", "warn"],
};

export function StatusBadge({ status }) {
  const [label, tone] = STATUS[status] || [status, "neutral"];
  return <Badge tone={tone}>{label}</Badge>;
}

export function Skeleton({ className = "h-4 w-full" }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function CardSkeletons({ n = 6 }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="rounded-xl border border-parchment p-4">
          <Skeleton className="mb-4 h-40 w-full" />
          <Skeleton className="mb-2 h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, icon = Info }) {
  const Icon = icon;
  return (
    <div className="rounded-xl border border-dashed border-sand bg-cream/40 p-10 text-center">
      <Icon className="mx-auto mb-3 text-gold" aria-hidden="true" />
      <p className="font-serif text-xl text-brown">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-xl border border-bad/30 bg-bad/5 p-6 text-center">
      <AlertTriangle className="mx-auto mb-2 text-bad" aria-hidden="true" />
      <p className="font-medium text-bad">Something went wrong</p>
      <p className="mt-1 text-sm text-muted">{error}</p>
      {onRetry && <Button variant="outline" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Notice({ tone = "warn", children }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${BADGE[tone]}`} role="note">
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Pagination({ page, count, pageSize = 12, onChange }) {
  const pages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={16} />
      </Button>
      <span className="text-sm text-muted">Page {page} of {pages}</span>
      <Button variant="outline" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <ChevronRight size={16} />
      </Button>
    </nav>
  );
}

// ---- Toasts -------------------------------------------------------------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, tone = "ok") => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, message, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`flex items-start justify-between gap-2 rounded-lg border bg-white px-4 py-3 text-sm shadow ${BADGE[t.tone]}`}>
            <span>{t.message}</span>
            <button aria-label="Dismiss" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}><X size={14} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---- Confirmation dialog ------------------------------------------------
export function ConfirmDialog({ open, title, children, confirmLabel = "Confirm", tone = "danger", onConfirm, onCancel, requireText }) {
  const ref = useRef(null);
  const [text, setText] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} className="m-auto w-[min(92vw,28rem)] rounded-xl border border-parchment bg-ivory p-6 backdrop:bg-black/40"
      onCancel={(e) => { e.preventDefault(); onCancel(); }} aria-labelledby="confirm-title" open={!ref.current?.showModal}>
      <h2 id="confirm-title" className="text-2xl">{title}</h2>
      <div className="mt-2 text-sm text-muted">{children}</div>
      {requireText !== undefined && (
        <textarea className="mt-3 w-full rounded-md border border-sand bg-white p-2 text-sm" rows={3} placeholder={requireText}
          aria-label={requireText} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant={tone} disabled={requireText !== undefined && !text.trim()} onClick={() => onConfirm(text)}>{confirmLabel}</Button>
      </div>
    </dialog>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-brown">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-bad" role="alert">{error}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-lg border border-sand bg-white px-3 py-2.5 text-sm text-charcoal placeholder:text-muted transition focus:border-gold focus:ring-2 focus:ring-gold/20 focus:outline-none";

export function ComingSoon({ title }) {
  return (
    <EmptyState title={`${title}: coming soon`}>This feature is not implemented yet.</EmptyState>
  );
}

export function fmtBytes(n) {
  if (!n && n !== 0) return "-";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function fmtDate(s) {
  return s ? new Date(s).toLocaleString() : "-";
}

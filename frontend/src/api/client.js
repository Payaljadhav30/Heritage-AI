import axios from "axios";

const ACCESS = "hai.access";
const REFRESH = "hai.refresh";

export const tokens = {
  get access() {
    try { return localStorage.getItem(ACCESS); } catch { return null; }
  },
  get refresh() {
    try { return localStorage.getItem(REFRESH); } catch { return null; }
  },
  set(access, refresh) {
    try {
      if (access) localStorage.setItem(ACCESS, access);
      if (refresh) localStorage.setItem(REFRESH, refresh);
    } catch { /* storage unavailable */ }
  },
  clear() {
    try { localStorage.removeItem(ACCESS); localStorage.removeItem(REFRESH); } catch { /* ignore */ }
  },
};

export const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE || "/api" });

api.interceptors.request.use((config) => {
  const t = tokens.access;
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

let refreshing = null;
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && tokens.refresh && !original._retried && !original.url.includes("/auth/token")) {
      original._retried = true;
      try {
        refreshing = refreshing || api.post("/auth/token/refresh/", { refresh: tokens.refresh });
        const { data } = await refreshing;
        tokens.set(data.access, data.refresh);
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch (e) {
        tokens.clear();
        window.dispatchEvent(new Event("hai:logout"));
        throw e;
      } finally {
        refreshing = null;
      }
    }
    throw error;
  },
);

/** Human-readable message from a DRF error response. */
export function errorMessage(err) {
  const d = err?.response?.data;
  if (!d) return err?.message || "Network error — is the backend running?";
  if (typeof d === "string") return d.slice(0, 300);
  if (d.detail) return d.detail;
  return Object.entries(d)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" ") : typeof v === "object" ? JSON.stringify(v) : v}`)
    .join("; ");
}

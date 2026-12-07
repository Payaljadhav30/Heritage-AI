import { useEffect, useState } from "react";

// Theme preference: "light" | "dark" | "system". Stored per browser; index.html applies it before first paint.
const KEY = "heritage-theme";
const mq = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function getPref() {
  try { return localStorage.getItem(KEY) || "system"; } catch { return "system"; }
}

function apply(pref) {
  const el = document.documentElement;
  if (pref === "system") el.removeAttribute("data-theme"); else el.setAttribute("data-theme", pref);
  window.dispatchEvent(new Event("themechange"));
}

export function setPref(pref) {
  try { pref === "system" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, pref); } catch { /* storage blocked */ }
  apply(pref);
}

export const resolvedDark = () => {
  const t = document.documentElement.getAttribute("data-theme");
  return t ? t === "dark" : !!mq()?.matches;
};

/** True while the page is rendering dark, following both the toggle and the OS setting. */
export function useIsDark() {
  const [dark, setDark] = useState(resolvedDark);
  useEffect(() => {
    const on = () => setDark(resolvedDark());
    const m = mq();
    m?.addEventListener?.("change", on);
    window.addEventListener("themechange", on);
    return () => { m?.removeEventListener?.("change", on); window.removeEventListener("themechange", on); };
  }, []);
  return dark;
}

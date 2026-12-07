import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import hi from "./hi.json";
import mr from "./mr.json";

/** Keys missing from hi/mr fall back to English; the UI shows a "translation incomplete" notice. */
export function completeness(lang) {
  const base = Object.keys(en);
  const target = { hi, mr, en }[lang] || {};
  const done = base.filter((k) => target[k]).length;
  return { done, total: base.length, complete: done === base.length };
}

let saved = "en";
try { saved = localStorage.getItem("hai.lang") || "en"; } catch { /* ignore */ }

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, hi: { translation: hi }, mr: { translation: mr } },
  lng: saved,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

i18n.on("languageChanged", (l) => {
  try { localStorage.setItem("hai.lang", l); } catch { /* ignore */ }
  document.documentElement.lang = l;
});

export default i18n;

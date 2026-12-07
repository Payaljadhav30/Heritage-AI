import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Landmark, Menu, Monitor, Moon, Sun, X } from "lucide-react";
import { getPref, setPref } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { completeness } from "../i18n";
import { Notice } from "./ui";

const THEMES = [["light", Sun, "Light"], ["dark", Moon, "Dark"], ["system", Monitor, "System"]];

function ThemeToggle() {
  const [pref, setP] = useState(getPref);
  const i = THEMES.findIndex(([k]) => k === pref);
  const [, Icon, label] = THEMES[i];
  const next = THEMES[(i + 1) % THEMES.length];
  return (
    <button type="button" onClick={() => { setPref(next[0]); setP(next[0]); }}
      className="rounded-full p-2 text-brown-soft transition hover:bg-cream"
      aria-label={`Theme: ${label}. Switch to ${next[2]}`} title={`Theme: ${label}`}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

function NavItem({ to, children, onClick }) {
  return (
    <NavLink to={to} onClick={onClick}
      className={({ isActive }) => `rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? "bg-panel text-on-panel" : "text-brown-soft hover:bg-cream"}`}>
      {children}
    </NavLink>
  );
}

export default function Layout() {
  const { t, i18n } = useTranslation();
  const { user, isAdmin, isLearner, canContribute, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const comp = completeness(i18n.language);
  const close = () => setOpen(false);
  const links = (
    <>
      <NavItem to="/" onClick={close}>{t("nav.home")}</NavItem>
      <NavItem to="/explore" onClick={close}>{t("nav.explore")}</NavItem>
      <NavItem to="/about" onClick={close}>{t("nav.about")}</NavItem>
      {isLearner && <NavItem to="/dashboard" onClick={close}>{t("nav.dashboard")}</NavItem>}
      {canContribute && <NavItem to="/contribute" onClick={close}>{t("nav.contribute")}</NavItem>}
      {isAdmin && <NavItem to="/admin" onClick={close}>{t("nav.admin")}</NavItem>}
    </>
  );
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-parchment/70 bg-ivory/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-serif text-xl font-semibold text-brown">
            <Landmark className="text-gold" aria-hidden="true" /> Heritage AI
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">{links}</nav>
          <div className="hidden items-center gap-2 md:flex">
            <ThemeToggle />
            <label className="sr-only" htmlFor="lang">Language</label>
            <select id="lang" value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}
              className="rounded-full border border-parchment bg-white px-3 py-1.5 text-sm">
              <option value="en">English</option>
              <option value="hi">हिन्दी (partial)</option>
              <option value="mr">मराठी (partial)</option>
            </select>
            {user ? (
              <>
                <span className="text-sm text-muted"><span className="font-medium text-brown">{user.username}</span> <span className="rounded-full bg-cream px-2 py-0.5 text-xs">{user.role}</span></span>
                <button onClick={logout} className="rounded-full px-3 py-2 text-sm text-brown hover:bg-cream">{t("nav.logout")}</button>
              </>
            ) : (
              <>
                <NavItem to="/login">{t("nav.login")}</NavItem>
                <Link to="/register" className="rounded-full bg-gold px-4 py-2 text-sm font-medium text-on-panel hover:brightness-110">{t("nav.register")}</Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 md:hidden"><ThemeToggle />
          <button aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button></div>
        </div>
        {open && (
          <nav className="flex flex-col gap-1 border-t border-parchment px-4 py-3 md:hidden" aria-label="Mobile">
            {links}
            <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)} aria-label="Language"
              className="mt-2 rounded-md border border-sand bg-white px-2 py-1 text-sm">
              <option value="en">English</option><option value="hi">हिन्दी (partial)</option><option value="mr">मराठी (partial)</option>
            </select>
            {user ? <button onClick={() => { logout(); close(); }} className="mt-2 text-left text-sm">{t("nav.logout")}</button>
              : <><NavItem to="/login" onClick={close}>{t("nav.login")}</NavItem><NavItem to="/register" onClick={close}>{t("nav.register")}</NavItem></>}
          </nav>
        )}
        {!comp.complete && (
          <div className="mx-auto max-w-6xl px-4 pb-2">
            <Notice tone="info">{t("common.translationIncomplete")} ({comp.done}/{comp.total})</Notice>
          </div>
        )}
      </header>
      <main id="main" className="flex-1"><Outlet /></main>
      <footer className="mt-12 bg-panel text-on-panel/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-10 text-sm md:flex-row md:items-center md:justify-between">
          <span className="font-serif text-lg text-on-panel">Heritage AI</span>
          <span>Final-year B.E. project. Seed and AI content is labelled until verified by an administrator.</span>
        </div>
      </footer>
    </div>
  );
}

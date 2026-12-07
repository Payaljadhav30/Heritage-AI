import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Landmark, Menu, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { completeness } from "../i18n";
import { Notice } from "./ui";

function NavItem({ to, children, onClick }) {
  return (
    <NavLink to={to} onClick={onClick}
      className={({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium ${isActive ? "bg-cream text-brown" : "text-brown-soft hover:bg-cream"}`}>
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
      <header className="sticky top-0 z-40 border-b border-parchment bg-ivory/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-serif text-2xl font-semibold text-brown">
            <Landmark className="text-gold" aria-hidden="true" /> Heritage AI
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">{links}</nav>
          <div className="hidden items-center gap-2 md:flex">
            <label className="sr-only" htmlFor="lang">Language</label>
            <select id="lang" value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}
              className="rounded-md border border-sand bg-white px-2 py-1 text-sm">
              <option value="en">English</option>
              <option value="hi">हिन्दी (partial)</option>
              <option value="mr">मराठी (partial)</option>
            </select>
            {user ? (
              <>
                <span className="text-sm text-muted">{user.username} · {user.role}</span>
                <button onClick={logout} className="rounded-md px-3 py-2 text-sm text-brown hover:bg-cream">{t("nav.logout")}</button>
              </>
            ) : (
              <>
                <NavItem to="/login">{t("nav.login")}</NavItem>
                <Link to="/register" className="rounded-md bg-brown px-3 py-2 text-sm text-ivory">{t("nav.register")}</Link>
              </>
            )}
          </div>
          <button className="md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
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
      <footer className="border-t border-parchment bg-cream/50">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted">
          Heritage AI — final-year B.E. project. Seed and AI content is labelled until verified by an administrator.
        </div>
      </footer>
    </div>
  );
}

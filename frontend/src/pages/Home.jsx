import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { BookOpenCheck, Camera, Box, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import MonumentCard from "../components/MonumentCard";
import { CardSkeletons, ErrorState } from "../components/ui";
import GopinathDemoCard from "../demo/gopinath/GopinathDemoCard"; // GOPINATH DEMO
import { SHOW_GOPINATH_DEMO } from "../demo/gopinath/config"; // GOPINATH DEMO

export default function Home() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ["monuments", "home"], queryFn: () => api.get("/monuments/").then((r) => r.data) });
  return (
    <>
      <section className="border-b border-parchment bg-gradient-to-b from-cream to-ivory">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight md:text-6xl">{t("home.title")}</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted">{t("home.subtitle")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/explore" className="rounded-md bg-brown px-5 py-3 text-ivory hover:bg-brown-soft">{t("home.cta.explore")}</Link>
            <Link to="/about" className="rounded-md border border-brown px-5 py-3 text-brown hover:bg-cream">{t("home.cta.learn")}</Link>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:grid-cols-4" aria-label="What Heritage AI does">
        {[
          [Camera, "Photo analysis", "Sharpness, exposure, duplicates and EXIF checked with OpenCV, with plain-language reasons."],
          [Box, "CPU 3D reconstruction", "COLMAP and OpenMVS run on a normal laptop, with real stage logs and timings."],
          [ShieldCheck, "Honest quality reports", "Mesh statistics and capture coverage, with no accuracy claims."],
          [BookOpenCheck, "Source-backed learning", "Click an element to learn about it. Every claim has a source and admin verification."],
        ].map(([Icon, title, text]) => (
          <div key={title} className="rounded-xl border border-parchment bg-white/60 p-5">
            <Icon className="mb-3 text-gold" aria-hidden="true" />
            <h2 className="text-xl">{title}</h2>
            <p className="mt-2 text-sm text-muted">{text}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="mb-6 text-3xl">Monuments</h2>
        {SHOW_GOPINATH_DEMO && <div className="mb-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><GopinathDemoCard /></div> /* GOPINATH DEMO */}
        {q.isLoading ? <CardSkeletons n={3} /> : q.isError ? <ErrorState error="Could not load monuments." onRetry={q.refetch} /> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {q.data.results.slice(0, 6).map((m) => <MonumentCard key={m.id} m={m} />)}
          </div>
        )}
      </section>
    </>
  );
}

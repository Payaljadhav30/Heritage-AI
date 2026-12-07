// import { useQuery } from "@tanstack/react-query";
// import { useTranslation } from "react-i18next";
// import { Link } from "react-router-dom";
// import { ArrowRight, BookOpenCheck, Camera, Box, ShieldCheck } from "lucide-react";
// import { api } from "../api/client";
// import MonumentCard from "../components/MonumentCard";
// import { CardSkeletons, ErrorState } from "../components/ui";
// import GopinathDemoCard from "../demo/gopinath/GopinathDemoCard"; // GOPINATH DEMO
// import { SHOW_GOPINATH_DEMO } from "../demo/gopinath/config"; // GOPINATH DEMO

// const STEPS = [
//   [Camera, "Photo analysis", "Sharpness, exposure, duplicates and EXIF checked with OpenCV, with plain-language reasons."],
//   [Box, "CPU 3D reconstruction", "COLMAP and OpenMVS run on a normal laptop, with real stage logs and timings."],
//   [ShieldCheck, "Honest quality reports", "Mesh statistics and capture coverage, with no accuracy claims."],
//   [BookOpenCheck, "Source-backed learning", "Click an element to learn about it. Every claim has a source and admin verification."],
// ];

// export default function Home() {
//   const { t } = useTranslation();
//   const q = useQuery({ queryKey: ["monuments", "home"], queryFn: () => api.get("/monuments/").then((r) => r.data) });
//   const list = q.data?.results || [];
//   return (
//     <>
//       <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 md:grid-cols-[1.15fr_1fr] md:pt-20">
//         <div className="rise">
//           <h1 className="text-4xl leading-[1.1] md:text-6xl">{t("home.title")}</h1>
//           <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t("home.subtitle")}</p>
//           <div className="mt-8 flex flex-wrap gap-3">
//             <Link to="/explore" className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 font-medium text-on-panel transition hover:brightness-110 active:scale-[0.98]">
//               {t("home.cta.explore")} <ArrowRight size={18} aria-hidden="true" />
//             </Link>
//             <Link to="/about" className="rounded-full border border-brown/25 px-6 py-3 font-medium text-brown transition hover:border-brown hover:bg-white active:scale-[0.98]">
//               {t("home.cta.learn")}
//             </Link>
//           </div>
//         </div>
//         {/* Real catalogue, not a decorative mock: the first monuments from the API. */}
//         <div className="rise overflow-hidden rounded-2xl bg-panel text-on-panel shadow-[0_24px_60px_-30px_rgba(29,34,38,.6)]" style={{ animationDelay: ".12s" }}>
//           <p className="px-6 pt-5 pb-3 text-sm text-on-panel/60">In the catalogue</p>
//           <ul className="divide-y divide-on-panel/10">
//             {(q.isLoading ? Array.from({ length: 4 }) : list.slice(0, 5)).map((m, i) => (
//               <li key={m?.id ?? i}>
//                 {m ? (
//                   <Link to={`/monuments/${m.slug}`} className="group flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-on-panel/5">
//                     <span>
//                       <span className="block font-serif text-2xl">{m.name}</span>
//                       <span className="text-sm text-on-panel/60">{[m.district, m.state].filter(Boolean).join(", ")}</span>
//                     </span>
//                     <ArrowRight size={18} className="shrink-0 text-accent-soft transition group-hover:translate-x-1" aria-hidden="true" />
//                   </Link>
//                 ) : <div className="m-6 h-10 rounded bg-on-panel/10" />}
//               </li>
//             ))}
//           </ul>
//         </div>
//       </section>

//       <section className="border-y border-parchment bg-white" aria-label="What Sanskriti Vision does">
//         <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-4 py-14 sm:grid-cols-2">
//           {STEPS.map(([Icon, title, text]) => (
//             <div key={title} className="flex gap-4">
//               <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gold-light text-gold-dark">
//                 <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
//               </span>
//               <div>
//                 <h2 className="text-xl">{title}</h2>
//                 <p className="mt-1 max-w-[46ch] text-muted">{text}</p>
//               </div>
//             </div>
//           ))}
//         </div>
//       </section>
// <<<<<<< HEAD

//       <section className="mx-auto max-w-6xl px-4 py-16">
//         <div className="mb-8 flex items-end justify-between gap-4">
//           <h2 className="text-3xl md:text-4xl">Monuments</h2>
//           <Link to="/explore" className="text-sm font-medium text-gold-dark hover:underline">See all</Link>
//         </div>
// =======
//       <section className="mx-auto max-w-6xl px-4 pb-16">
//         <h2 className="mb-6 text-3xl">Monuments</h2>
//         {SHOW_GOPINATH_DEMO && <div className="mb-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><GopinathDemoCard /></div> /* GOPINATH DEMO */}
// >>>>>>> origin/claude/keen-keller-h1t6hx
//         {q.isLoading ? <CardSkeletons n={3} /> : q.isError ? <ErrorState error="Could not load monuments." onRetry={q.refetch} /> : (
//           <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
//             {list.slice(0, 6).map((m) => <MonumentCard key={m.id} m={m} />)}
//           </div>
//         )}
//       </section>
//     </>
//   );
// }










import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpenCheck, Camera, Box, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import MonumentCard from "../components/MonumentCard";
import { CardSkeletons, ErrorState } from "../components/ui";
import GopinathDemoCard from "../demo/gopinath/GopinathDemoCard";
import { SHOW_GOPINATH_DEMO } from "../demo/gopinath/config";

const STEPS = [
  [Camera, "Photo analysis", "Sharpness, exposure, duplicates and EXIF checked with OpenCV, with plain-language reasons."],
  [Box, "CPU 3D reconstruction", "COLMAP and OpenMVS run on a normal laptop, with real stage logs and timings."],
  [ShieldCheck, "Honest quality reports", "Mesh statistics and capture coverage, with no accuracy claims."],
  [BookOpenCheck, "Source-backed learning", "Click an element to learn about it. Every claim has a source and admin verification."],
];

export default function Home() {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: ["monuments", "home"],
    queryFn: () => api.get("/monuments/").then((r) => r.data),
  });

  const list = q.data?.results || [];

  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 md:grid-cols-[1.15fr_1fr] md:pt-20">
        <div className="rise">
          <h1 className="text-4xl leading-[1.1] md:text-6xl">
            {t("home.title")}
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            {t("home.subtitle")}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 font-medium text-on-panel transition hover:brightness-110 active:scale-[0.98]"
            >
              {t("home.cta.explore")}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>

            <Link
              to="/about"
              className="rounded-full border border-brown/25 px-6 py-3 font-medium text-brown transition hover:border-brown hover:bg-white active:scale-[0.98]"
            >
              {t("home.cta.learn")}
            </Link>
          </div>
        </div>

        <div
          className="rise overflow-hidden rounded-2xl bg-panel text-on-panel shadow-[0_24px_60px_-30px_rgba(29,34,38,.6)]"
          style={{ animationDelay: ".12s" }}
        >
          <p className="px-6 pt-5 pb-3 text-sm text-on-panel/60">
            In the catalogue
          </p>

          <ul className="divide-y divide-on-panel/10">
            {(q.isLoading ? Array.from({ length: 4 }) : list.slice(0, 5)).map((m, i) => (
              <li key={m?.id ?? i}>
                {m ? (
                  <Link
                    to={`/monuments/${m.slug}`}
                    className="group flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-on-panel/5"
                  >
                    <span>
                      <span className="block font-serif text-2xl">
                        {m.name}
                      </span>
                      <span className="text-sm text-on-panel/60">
                        {[m.district, m.state].filter(Boolean).join(", ")}
                      </span>
                    </span>

                    <ArrowRight
                      size={18}
                      className="shrink-0 text-accent-soft transition group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                ) : (
                  <div className="m-6 h-10 rounded bg-on-panel/10" />
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        className="border-y border-parchment bg-white"
        aria-label="What Sanskriti Vision does"
      >
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-4 py-14 sm:grid-cols-2">
          {STEPS.map(([Icon, title, text]) => (
            <div key={title} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gold-light text-gold-dark">
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>

              <div>
                <h2 className="text-xl">{title}</h2>
                <p className="mt-1 max-w-[46ch] text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="text-3xl md:text-4xl">Monuments</h2>

          <Link
            to="/explore"
            className="text-sm font-medium text-gold-dark hover:underline"
          >
            See all
          </Link>
        </div>

        {SHOW_GOPINATH_DEMO && (
          <div className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <GopinathDemoCard />
          </div>
        )}

        {q.isLoading ? (
          <CardSkeletons n={3} />
        ) : q.isError ? (
          <ErrorState
            error="Could not load monuments."
            onRetry={q.refetch}
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.slice(0, 6).map((m) => (
              <MonumentCard key={m.id} m={m} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}


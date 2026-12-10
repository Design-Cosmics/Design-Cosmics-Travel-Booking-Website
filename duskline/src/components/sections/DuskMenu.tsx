"use client";

import Image from "next/image";
import { Plane } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { gsap } from "@/lib/scroll";
import { useIsoLayoutEffect } from "@/lib/hooks";
import { mulberry32 } from "@/mock/seats";
import { ARRIVAL_MINUTES, DEPARTURE_MINUTES, MENU, type MenuIllustration, type MenuMoment } from "@/mock/menu";
import { useBooking } from "@/store/booking";

/**
 * The Dusk Menu — a tasting menu laid out along the flight's own timeline.
 *
 * Desktop: the section pins and the courses scrub past horizontally while
 * the sky behind runs from sunset gold → rose → violet → night → pre-dawn.
 * Mobile: the same moments stack vertically over a sticky sky.
 * All per-frame updates (sky, clock, plane) are direct DOM writes — no
 * React re-render while scrolling.
 */

/* ------------------------------------------------------------------ */
/* Time helpers                                                        */
/* ------------------------------------------------------------------ */

const ALTITUDE: [number, number][] = [
  [0, 0],
  [DEPARTURE_MINUTES, 0],
  [85, 31000],
  [150, 39000],
  [200, 41000],
  [690, 41000],
  [740, 37000],
  [775, 9000],
  [ARRIVAL_MINUTES, 0],
];

/** Sky keyframes by minutes after 18:00: [minutes, zenith, mid, horizon]. */
const SKY: [number, string, string, string][] = [
  [0, "#2b3a6e", "#a8654f", "#f2a964"],
  [85, "#2a3366", "#b5604f", "#f19a5e"],
  [150, "#262a5e", "#a8506a", "#e5826a"],
  [220, "#141a45", "#4b3473", "#a05a7e"],
  [300, "#070b20", "#121840", "#2c2452"],
  [400, "#04060f", "#0a0f2c", "#1a1a3c"],
  [660, "#060a1c", "#141a40", "#322a56"],
  [730, "#1a2350", "#4b3d72", "#c77a76"],
  [ARRIVAL_MINUTES, "#2d3e72", "#8a6a8a", "#f2b07c"],
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function piecewise(knots: [number, number][], x: number) {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    const [x1, y1] = knots[i];
    const [x0, y0] = knots[i - 1];
    if (x <= x1) return lerp(y0, y1, x1 === x0 ? 1 : (x - x0) / (x1 - x0));
  }
  return knots[knots.length - 1][1];
}

function hexToRgb(h: string) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const SKY_RGB = SKY.map(([m, a, b, c]) => [m, hexToRgb(a), hexToRgb(b), hexToRgb(c)] as const);

function skyAt(m: number) {
  let i = 1;
  while (i < SKY_RGB.length - 1 && m > SKY_RGB[i][0]) i++;
  const a = SKY_RGB[i - 1];
  const b = SKY_RGB[i];
  const t = smooth((m - a[0]) / (b[0] - a[0]));
  const mixc = (x: number[], y: number[]) => `rgb(${x.map((v, k) => Math.round(lerp(v, y[k], t))).join(",")})`;
  return [mixc(a[1], b[1]), mixc(a[2], b[2]), mixc(a[3], b[3])];
}

function clock(m: number) {
  const total = (18 * 60 + Math.round(m)) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function phase(m: number) {
  if (m < DEPARTURE_MINUTES) return "Boarding · sun up";
  if (m < 120) return "Golden hour";
  if (m < 185) return "Sunset";
  if (m < 260) return "Violet hour";
  if (m < 660) return "Night · stars out";
  if (m < 725) return "Pre-dawn";
  return "First light";
}

function altLabel(ft: number) {
  if (ft < 50) return "At the gate";
  if (ft < 18000) return `${Math.round(ft / 100) * 100} ft`;
  return `FL ${Math.round(ft / 1000) * 10}`;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function DuskMenu() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef<SVGSVGElement>(null);
  const sunRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const altRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<HTMLSpanElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const flownRef = useRef<HTMLDivElement>(null);
  const knotsRef = useRef<[number, number][]>([
    [0, 0],
    [1, ARRIVAL_MINUTES],
  ]);
  const [ticks, setTicks] = useState<number[]>([]);
  const { state } = useBooking();

  const stars = useMemo(() => {
    const r = mulberry32(1840);
    return Array.from({ length: 170 }, () => {
      const big = r() < 0.08;
      return { x: r() * 1000, y: Math.pow(r(), 1.4) * 520, s: big ? 1.3 + r() * 0.9 : 0.4 + r() * 0.6, d: r() * 6, o: 0.4 + r() * 0.6 };
    });
  }, []);

  useIsoLayoutEffect(() => {
    const section = root.current;
    const rail = track.current;
    if (!section || !rail) return;

    const apply = (p: number) => {
      const m = piecewise(knotsRef.current, clamp01(p));
      const [top, mid, bot] = skyAt(m);
      if (skyRef.current) {
        skyRef.current.style.background = `linear-gradient(180deg, ${top} 0%, ${mid} 62%, ${bot} 100%)`;
      }
      if (starsRef.current) starsRef.current.style.opacity = String(smooth((m - 190) / 90) * (1 - smooth((m - 690) / 60)));
      if (sunRef.current) {
        const evening = 1 - smooth((m - 110) / 70);
        const morning = smooth((m - 700) / 90);
        const set = smooth(m / 170);
        const rise = 1 - smooth((m - 700) / 90);
        const y = m < 400 ? set : rise;
        sunRef.current.style.opacity = String(Math.max(evening, morning));
        sunRef.current.style.transform = `translate(-50%, ${y * 55}%)`;
      }
      if (clockRef.current) clockRef.current.textContent = clock(m);
      if (altRef.current) altRef.current.textContent = altLabel(piecewise(ALTITUDE, m));
      if (phaseRef.current) phaseRef.current.textContent = phase(m);
      if (planeRef.current) planeRef.current.style.left = `${p * 100}%`;
      if (flownRef.current) flownRef.current.style.transform = `scaleX(${p})`;
    };

    const setKnots = (centers: number[]) => {
      const knots: [number, number][] = [[0, 0]];
      let prev = 0;
      centers.forEach((c, i) => {
        const x = Math.min(0.999 - (centers.length - i) * 0.001, Math.max(prev + 0.001, c));
        knots.push([x, MENU[i].minutes]);
        prev = x;
      });
      knots.push([1, ARRIVAL_MINUTES]);
      knotsRef.current = knots;
      setTicks(knots.slice(1, -1).map((k) => k[0]));
    };

    const panels = () => Array.from(rail.querySelectorAll<HTMLElement>("[data-moment]"));

    const mm = gsap.matchMedia(section);
    mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
      const { desktop, reduce } = ctx.conditions as { desktop: boolean; reduce: boolean };

      if (desktop) {
        const distance = () => Math.max(1, rail.scrollWidth - window.innerWidth);
        const measure = () => {
          const d = distance();
          setKnots(panels().map((el) => (el.offsetLeft + el.offsetWidth / 2 - window.innerWidth / 2) / d));
        };
        const tween = gsap.to(rail, {
          x: () => -distance(),
          ease: "none",
          onUpdate() {
            apply(this.progress());
          },
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: reduce ? true : 0.9,
            invalidateOnRefresh: true,
            anticipatePin: 1,
            onRefreshInit: measure,
          },
        });
        measure();
        apply(0);

        if (!reduce) {
          panels().forEach((panel) => {
            gsap.from(panel.querySelectorAll("[data-reveal]"), {
              opacity: 0,
              y: 34,
              filter: "blur(8px)",
              stagger: 0.07,
              duration: 1.2,
              ease: "expo.out",
              scrollTrigger: { trigger: panel, containerAnimation: tween, start: "left 78%" },
            });
            const fig = panel.querySelector("[data-drift]");
            if (fig) {
              gsap.fromTo(
                fig,
                { xPercent: 18 },
                { xPercent: -18, ease: "none", scrollTrigger: { trigger: panel, containerAnimation: tween, start: "left right", end: "right left", scrub: true } }
              );
            }
          });
        }
      } else {
        const measure = () => {
          const top = section.getBoundingClientRect().top;
          const d = Math.max(1, section.offsetHeight - window.innerHeight);
          setKnots(
            panels().map((el) => {
              const r = el.getBoundingClientRect();
              return (r.top - top + r.height / 2 - window.innerHeight / 2) / d;
            })
          );
        };
        gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom bottom",
            scrub: reduce ? true : 0.6,
            onRefreshInit: measure,
            onUpdate: (self) => apply(self.progress),
          },
        });
        measure();
        apply(0);
        if (!reduce) {
          panels().forEach((panel) =>
            gsap.from(panel.querySelectorAll("[data-reveal]"), {
              opacity: 0,
              y: 26,
              stagger: 0.07,
              duration: 1,
              ease: "expo.out",
              scrollTrigger: { trigger: panel, start: "top 80%" },
            })
          );
        }
      }
    });
    return () => mm.revert();
  }, []);

  return (
    <section id="dining" ref={root} aria-label="The Dusk Menu" className="relative bg-ink text-ivory">
      <style>{`
        @keyframes dm-twinkle { 0%,100% { opacity: var(--o); } 50% { opacity: calc(var(--o) * 0.35); } }
        .dm-star { animation: dm-twinkle 4.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .dm-star { animation: none; } }
      `}</style>
      <div className="relative md:h-svh md:overflow-hidden">
        {/* Sky — sticky behind the stack on mobile, fills the pinned stage on desktop */}
        <div className="pointer-events-none sticky top-0 z-0 -mb-[100svh] h-svh overflow-hidden" aria-hidden>
          <div ref={skyRef} className="absolute inset-0" style={{ background: "linear-gradient(180deg,#2b3a6e 0%,#a8654f 62%,#f2a964 100%)" }} />
          <div
            ref={sunRef}
            className="absolute bottom-[4%] left-[62%] h-[46vh] w-[46vh] rounded-full"
            style={{ background: "radial-gradient(circle, rgba(255,214,150,0.95) 0%, rgba(255,170,100,0.45) 18%, rgba(255,140,90,0.12) 45%, transparent 70%)", transform: "translate(-50%, 0%)" }}
          />
          <svg ref={starsRef} viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" style={{ opacity: 0 }}>
            {stars.map((s, i) => (
              <circle
                key={i}
                cx={s.x}
                cy={s.y}
                r={s.s}
                fill="#fff6ea"
                className="dm-star"
                style={{ ["--o" as string]: s.o, opacity: s.o, animationDelay: `${s.d}s` } as CSSProperties}
              />
            ))}
          </svg>
          {/* cloud deck */}
          <svg viewBox="0 0 1000 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[20vh] w-full blur-[6px]">
            <path d="M0 70 C120 40 220 80 340 58 S560 30 680 60 S880 44 1000 62 V120 H0 Z" fill="rgba(11,16,32,0.32)" />
            <path d="M0 92 C160 74 260 100 420 84 S700 70 820 88 S940 80 1000 86 V120 H0 Z" fill="rgba(11,16,32,0.5)" />
          </svg>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,16,32,0.45)_0%,rgba(11,16,32,0.05)_38%,rgba(11,16,32,0.05)_70%,rgba(11,16,32,0.55)_100%)]" />

          {/* HUD: flight clock */}
          <div className="absolute right-5 top-20 text-right md:right-[5vw] md:top-[11vh]">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.3em] text-ivory/55">Flight time · origin local</p>
            <p className="mt-1 font-mono text-[clamp(30px,3.4vw,52px)] leading-none tracking-[0.04em] tabular-nums text-ivory">
              <span ref={clockRef}>18:00</span>
            </p>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.26em] text-champagne/90">
              <span ref={altRef}>At the gate</span>
              <span className="mx-2 text-ivory/30">·</span>
              <span ref={phaseRef}>Boarding · sun up</span>
            </p>
          </div>

          {/* Route line with the travelling plane (desktop) */}
          <div className="absolute inset-x-[5vw] bottom-[7vh] hidden md:block">
            <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.28em] text-ivory/60">
              <span>
                {state.origin} · Dep 18:40
              </span>
              <span>
                Arr 07:10 · {state.destination}
              </span>
            </div>
            <div className="relative mt-3 h-6">
              <div className="absolute inset-x-0 top-1/2 h-px bg-[repeating-linear-gradient(90deg,rgba(244,239,232,0.35)_0_4px,transparent_4px_10px)]" />
              <div ref={flownRef} className="absolute inset-x-0 top-1/2 h-px origin-left bg-champagne" style={{ transform: "scaleX(0)" }} />
              {ticks.map((t, i) => (
                <div key={i} className="absolute top-1/2 -translate-x-1/2" style={{ left: `${t * 100}%` }}>
                  <span className="block h-2 w-px -translate-y-1/2 bg-ivory/60" />
                  <span className="absolute left-1/2 top-3 -translate-x-1/2 font-serif text-[13px] italic text-ivory/60">{MENU[i].numeral}</span>
                </div>
              ))}
              <div ref={planeRef} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: "0%" }}>
                <span className="grid h-6 w-6 place-items-center rounded-full bg-ink/40 backdrop-blur-sm">
                  <Plane className="h-3.5 w-3.5 rotate-45 fill-champagne text-champagne" strokeWidth={1.25} />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* The track */}
        <div ref={track} className="relative z-10 flex flex-col md:h-svh md:w-max md:flex-row md:items-stretch">
          <Intro />
          {MENU.map((m, i) => (
            <Moment key={m.id} m={m} index={i} />
          ))}
          <Outro />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */

function Intro() {
  return (
    <div className="flex min-h-svh shrink-0 flex-col justify-center px-6 pb-[16vh] pt-36 md:w-screen md:min-h-0 md:px-[6vw] md:pt-0">
      <p className="eyebrow text-champagne/90">Chapter · The Dusk Menu</p>
      <h2 className="mt-5 max-w-[12ch] font-serif text-[clamp(64px,9.5vw,156px)] leading-[0.86] tracking-[-0.025em]">
        Dinner, served by the <span className="italic text-champagne">light.</span>
      </h2>
      <p className="mt-8 max-w-md text-[15.5px] leading-relaxed text-ivory/78">
        Six courses, timed to the sky outside your window — from a coupe at the gate to coffee at first light. The galley watches the
        horizon, not the clock.
      </p>
      <p className="mt-10 hidden items-center gap-3 font-mono text-[10px] uppercase tracking-[0.3em] text-ivory/55 md:flex">
        Scroll to fly <span className="inline-block h-px w-16 bg-ivory/40" /> →
      </p>
    </div>
  );
}

function Outro() {
  return (
    <div className="flex shrink-0 flex-col justify-center px-6 py-[18vh] md:w-[62vw] md:px-[8vw] md:py-0">
      <p className="eyebrow text-champagne/90">07:10 · On stand</p>
      <p className="mt-4 max-w-[16ch] font-serif text-[clamp(40px,5vw,84px)] leading-[0.92]">
        The menu changes with the <span className="italic text-champagne">season</span>, never with the sky.
      </p>
      <p className="mt-6 max-w-sm text-[14px] leading-relaxed text-ivory/65">
        Dietary requests and the full cellar list are taken at booking. Every cabin is served the same six moments.
      </p>
    </div>
  );
}

function CourseName({ m }: { m: MenuMoment }) {
  const i = m.course.indexOf(m.accent);
  if (i < 0) return <>{m.course}</>;
  return (
    <>
      {m.course.slice(0, i)}
      <span className="italic text-champagne">{m.accent}</span>
      {m.course.slice(i + m.accent.length)}
    </>
  );
}

function Moment({ m, index }: { m: MenuMoment; index: number }) {
  const low = index % 2 === 1;
  return (
    <article
      data-moment
      aria-label={`${m.time} — ${m.course}`}
      className={`relative flex shrink-0 flex-col justify-center px-6 py-[12vh] md:w-[min(64vw,900px)] md:px-[4vw] md:py-0 ${low ? "md:pt-[14vh]" : "md:pb-[16vh]"}`}
    >
      <div data-reveal className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.26em] text-ivory/75">
        <span className="text-champagne">{m.time}</span>
        <span className="h-px w-12 bg-ivory/35" />
        <span>{altLabel(m.altitude)}</span>
      </div>
      <p data-reveal className="mt-3 font-serif text-[clamp(17px,1.5vw,21px)] italic text-ivory/70">
        {m.sky}
      </p>

      <div className="mt-8 flex items-end gap-8 md:mt-10 md:gap-12">
        <div className="min-w-0 flex-1">
          <span data-reveal className="block font-serif text-[clamp(56px,6vw,96px)] italic leading-[0.7] text-ivory/15">
            {m.numeral}
          </span>
          <h3 data-reveal className="mt-3 max-w-[14ch] font-serif text-[clamp(40px,4.4vw,72px)] leading-[0.92] tracking-[-0.015em]">
            <CourseName m={m} />
          </h3>
          <p data-reveal className="mt-5 max-w-[42ch] text-[14.5px] leading-relaxed text-ivory/75">
            {m.description}
          </p>
          <div data-reveal className="mt-6 flex max-w-[42ch] items-baseline gap-4 border-t border-ivory/15 pt-4">
            <span className="eyebrow shrink-0 text-[9.5px] text-ivory/50">{m.pairing.kind}</span>
            <span className="font-serif text-[19px] leading-snug text-ivory/90">{m.pairing.name}</span>
          </div>
        </div>

        <div data-reveal className="hidden shrink-0 sm:block">
          {m.photo ? (
            <figure data-drift className="w-[clamp(150px,15vw,230px)]">
              <div className="relative aspect-[3/4] overflow-hidden rounded-t-[200px] border border-champagne/25 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)]">
                <Image src={m.photo.src} alt={m.photo.alt} fill sizes="230px" className="object-cover" />
              </div>
              <figcaption className="mt-2 font-mono text-[9px] uppercase tracking-[0.26em] text-ivory/45">
                {m.numeral} · {m.time}
              </figcaption>
            </figure>
          ) : (
            <div data-drift className="text-champagne/85">
              <Illustration kind={m.illustration} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Line illustrations                                                  */
/* ------------------------------------------------------------------ */

function Illustration({ kind }: { kind: MenuIllustration }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 80 80" className="h-[clamp(96px,9vw,140px)] w-[clamp(96px,9vw,140px)]" aria-hidden {...common}>
      {kind === "coupe" && (
        <>
          <path d="M18 24 H62" />
          <path d="M18 24 Q22 42 40 42 Q58 42 62 24" />
          <path d="M40 42 V62" />
          <path d="M28 65 Q40 61 52 65" />
          <circle cx="34" cy="31" r="0.9" />
          <circle cx="44" cy="28" r="0.7" />
          <circle cx="40" cy="35" r="0.6" />
          <path d="M52 14 l2 -4 M58 16 l4 -3 M46 13 l0 -4" opacity="0.6" />
        </>
      )}
      {kind === "spoon" && (
        <>
          <ellipse cx="30" cy="48" rx="15" ry="8" />
          <path d="M44 45 L72 32" />
          <circle cx="30" cy="42" r="6" />
          <path d="M24 37 q-6 -9 3 -13 q3 7 -3 13" />
          <path d="M10 62 H50" opacity="0.4" />
        </>
      )}
      {kind === "cloche" && (
        <>
          <ellipse cx="40" cy="60" rx="31" ry="5" />
          <path d="M14 58 Q14 26 40 26 Q66 26 66 58" />
          <circle cx="40" cy="22" r="3" />
          <path d="M23 48 Q25 36 35 32" opacity="0.6" />
          <path d="M8 66 Q40 74 72 66" opacity="0.4" />
        </>
      )}
      {kind === "tart" && (
        <>
          <path d="M22 46 H58 L56 62 Q40 66 24 62 Z" />
          <path d="M28 47 V63 M34 47 V64 M40 47 V65 M46 47 V64 M52 47 V63" opacity="0.45" />
          <path d="M22 46 Q22 30 40 29 Q58 30 58 46" />
          <path d="M44 24 L54 14" />
          <path d="M14 22 l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z" opacity="0.7" />
        </>
      )}
      {kind === "teapot" && (
        <>
          <path d="M20 46 Q20 64 40 64 Q60 64 60 46 Q60 36 40 36 Q20 36 20 46 Z" />
          <path d="M30 36 Q40 28 50 36" />
          <circle cx="40" cy="28" r="2" />
          <path d="M21 48 Q11 46 8 36" />
          <path d="M59 42 Q71 43 68 54 Q66 58 59 56" />
          <path d="M6 31 q-2 -4 1 -7 q3 -3 0 -7" opacity="0.5" />
          <circle cx="66" cy="14" r="0.9" />
          <circle cx="58" cy="9" r="0.6" />
          <circle cx="73" cy="22" r="0.6" />
        </>
      )}
      {kind === "cup" && (
        <>
          <path d="M22 38 H54 V48 Q54 62 38 62 Q22 62 22 48 Z" />
          <path d="M54 41 Q64 41 62 49 Q60 54 54 53" />
          <path d="M12 66 Q38 72 64 66" />
          <path d="M33 30 q-3 -4 0 -8 q3 -4 0 -8 M42 30 q-3 -4 0 -8 q3 -4 0 -8" opacity="0.55" />
          <path d="M4 76 H76" opacity="0.35" />
        </>
      )}
    </svg>
  );
}

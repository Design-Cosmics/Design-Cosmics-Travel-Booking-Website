"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CABINS, getCabin, type CabinId } from "@/lib/api";
import { CUTAWAY, journey } from "@/lib/journey";
import { useBooking } from "@/store/booking";
import { CutawaySvg, useOpenCounts } from "./Cutaway";
import { usd } from "@/lib/format";

/**
 * The roof-off cabin plan. Its transform is written every frame by the 3D
 * camera rig so it stays glued to the fuselage.
 */
export function CutawayOverlay({
  hover,
  setHover,
  onEnter,
}: {
  hover: CabinId | null;
  setHover: (c: CabinId | null) => void;
  onEnter: (c: CabinId) => void;
}) {
  const { state } = useBooking();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    journey.overlayEl = ref.current;
    return () => {
      journey.overlayEl = null;
    };
  }, []);
  const selected = useMemo(() => new Set(state.selectedSeats.map((s) => `${s.cabin}:${s.id}`)), [state.selectedSeats]);

  return (
    <div
      ref={ref}
      className="absolute left-0 top-0 z-10 origin-top-left"
      style={{ width: CUTAWAY.svgW, height: CUTAWAY.svgH, opacity: 0, pointerEvents: "none" }}
    >
      <div className="absolute inset-0 rounded-full shadow-[0_0_40px_rgba(0,0,0,0.35)]" />
      <CutawaySvg flight={state.flight} selected={selected} />
      {CABINS.map((c) => (
        <button
          key={c.id}
          data-zone={c.id}
          aria-label={`Step inside ${c.name}`}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(c.id)}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover(c.id)}
          onBlur={() => setHover(null)}
          onClick={() => onEnter(c.id)}
          className="absolute top-[4px] cursor-pointer outline-none transition-[background-color,box-shadow] duration-300"
          style={{
            left: c.span[0] * CUTAWAY.svgW - 4,
            width: (c.span[1] - c.span[0]) * CUTAWAY.svgW + 8,
            height: CUTAWAY.svgH - 8,
            borderRadius: c.id === "economy" ? "60px 8px 8px 60px" : c.id === "observatory" ? "8px 60px 60px 8px" : 8,
            backgroundColor: hover === c.id ? "rgba(217,133,96,0.14)" : "transparent",
            boxShadow: hover === c.id ? "inset 0 0 0 2px rgba(217,133,96,0.85)" : "none",
          }}
        />
      ))}
    </div>
  );
}

export function CabinHoverCard({ cabin }: { cabin: CabinId | null }) {
  const { state } = useBooking();
  const counts = useOpenCounts(state.flight);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    if (!cabin) return;
    const el = document.querySelector<HTMLElement>(`[data-zone="${cabin}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150);
    // Measuring layout before paint is what layout effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPos({ x, y: Math.max(r.top - 14, 90) });
  }, [cabin]);

  const c = cabin ? getCabin(cabin) : null;
  return (
    <AnimatePresence>
      {c && pos && (
        <motion.div
          key={c.id}
          initial={{ opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="glass-light pointer-events-none fixed z-30 flex -translate-x-1/2 -translate-y-full items-stretch rounded-xl"
          style={{ left: pos.x, top: pos.y }}
        >
          <div className="px-4 py-3">
            <div className="eyebrow text-[8.5px] text-midnight/50">
              Cabin 0{c.index} / 04 · {c.layout}
            </div>
            <div className="mt-1 font-serif text-[26px] leading-none">{c.name}</div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-midnight/60">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              {c.id === "observatory" ? "One suite · available" : `${counts[c.id]} seats left`}
            </div>
          </div>
          <div className="flex flex-col items-end justify-center rounded-r-xl border-l border-midnight/10 bg-[#f3e1d2] px-4">
            <span className="eyebrow text-[8px] text-midnight/45">USD</span>
            <span className="font-mono text-lg text-ember">
              {c.id === "observatory" ? "" : "from "}
              {usd(c.from)}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

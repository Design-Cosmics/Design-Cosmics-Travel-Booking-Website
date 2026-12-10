"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useRef, useState } from "react";
import { getCabin, getSeatMap, type Cabin, type Seat } from "@/lib/api";
import { useElementWidth, useMediaQuery } from "@/lib/hooks";
import { useBooking } from "@/store/booking";
import { usd } from "@/lib/format";

const MAX_COL: Record<Cabin["id"], number> = { economy: 36, premium: 58, first: 96, observatory: 200 };

type Hover = { seat: Seat; rect: DOMRect } | null;

export function SeatStage() {
  const { state, dispatch } = useBooking();
  const cabin = getCabin(state.activeCabin);
  const seats = useMemo(() => getSeatMap(state.flight, cabin.id), [state.flight, cabin.id]);
  const vertical = useMediaQuery("(max-width: 767px)");
  const [hover, setHover] = useState<Hover>(null);

  const mine = useMemo(() => new Set(state.selectedSeats.map((s) => `${s.cabin}:${s.id}`)), [state.selectedSeats]);

  const pick = (seat: Seat, el: HTMLElement) => {
    if (seat.status === "taken") {
      setHover({ seat, rect: el.getBoundingClientRect() });
      return;
    }
    dispatch({ type: "toggleSeat", seat });
    setHover({ seat, rect: el.getBoundingClientRect() });
  };

  return (
    <div className="pointer-events-auto relative flex h-full w-full items-center justify-center">
      <AnimatePresence mode="wait">
        <motion.div
          key={cabin.id + state.flight.id}
          initial={{ opacity: 0, scale: 0.96, filter: "blur(6px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, scale: 1.03, filter: "blur(6px)" }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="flex w-full justify-center"
        >
          {cabin.id === "observatory" ? (
            <ObservatorySuite seat={seats[0]} selected={mine.has(`observatory:${seats[0].id}`)} onPick={pick} setHover={setHover} />
          ) : vertical ? (
            <VerticalMap cabin={cabin} seats={seats} mine={mine} onPick={pick} setHover={setHover} />
          ) : (
            <HorizontalMap cabin={cabin} seats={seats} mine={mine} onPick={pick} setHover={setHover} />
          )}
        </motion.div>
      </AnimatePresence>
      <SeatCard hover={hover} mine={hover ? mine.has(`${hover.seat.cabin}:${hover.seat.id}`) : false} />
    </div>
  );
}

type MapProps = {
  cabin: Cabin;
  seats: Seat[];
  mine: Set<string>;
  onPick: (s: Seat, el: HTMLElement) => void;
  setHover: (h: Hover) => void;
};

function SeatButton({
  seat,
  selected,
  size,
  vertical,
  cabin,
  onPick,
  setHover,
}: {
  seat: Seat;
  selected: boolean;
  size: { w: number; h: number };
  vertical: boolean;
  cabin: Cabin;
  onPick: MapProps["onPick"];
  setHover: MapProps["setHover"];
}) {
  const taken = seat.status === "taken";
  const isSuite = cabin.id === "first";
  const base = taken
    ? "bg-[#1e2654] border-[#141a3c]"
    : cabin.id === "premium"
      ? "bg-[#e9d2bb] border-[#c88656]/60 hover:bg-[#f0dcc6]"
      : isSuite
        ? "bg-[#fbf6ee] border-[#b8976d] hover:bg-white"
        : "bg-[#f4ede2] border-[#d8cbb6] hover:bg-white";
  return (
    <button
      type="button"
      aria-label={`Seat ${seat.id}, ${seat.position}, ${taken ? "taken" : `open, ${usd(seat.price)} US dollars`}${selected ? ", selected" : ""}`}
      aria-pressed={selected}
      aria-disabled={taken}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover({ seat, rect: e.currentTarget.getBoundingClientRect() })}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      onFocus={(e) => setHover({ seat, rect: e.currentTarget.getBoundingClientRect() })}
      onBlur={() => setHover(null)}
      onClick={(e) => onPick(seat, e.currentTarget)}
      className={`relative rounded-[5px] border transition-[transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(.22,1,.36,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember ${
        taken ? "cursor-not-allowed" : "cursor-pointer hover:-translate-y-px hover:shadow-[0_6px_14px_-6px_rgba(16,23,43,0.5)]"
      } ${selected ? "!border-[#b9603d] !bg-ember shadow-[0_0_0_3px_rgba(217,133,96,0.35),0_8px_20px_-6px_rgba(217,133,96,0.9)]" : base}`}
      style={{ width: size.w, height: size.h }}
    >
      {/* backrest on the aft side */}
      <span
        className={`absolute rounded-[3px] ${selected ? "bg-[#a6532f]" : taken ? "bg-[#2c3670]" : cabin.id === "premium" ? "bg-[#c88656]" : "bg-[#d9ccb6]"}`}
        style={
          vertical
            ? { left: "12%", right: "12%", bottom: 2, height: Math.max(3, size.h * 0.18) }
            : { top: "12%", bottom: "12%", left: 2, width: Math.max(3, size.w * 0.18) }
        }
      />
      {isSuite && !taken && (
        <span
          className={`absolute rounded-sm ${selected ? "bg-[#f6c3a8]" : "bg-[#ece0cc]"}`}
          style={vertical ? { left: "30%", right: "30%", top: 5, bottom: "30%" } : { top: "30%", bottom: "30%", left: "30%", right: 5 }}
        />
      )}
    </button>
  );
}

function HorizontalMap({ cabin, seats, mine, onPick, setHover }: MapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const avail = useElementWidth(wrap);
  const rows = useMemo(() => [...cabin.rows].reverse(), [cabin.rows]);
  const col = Math.max(20, Math.min(MAX_COL[cabin.id], (avail - 170) / rows.length));
  const seatW = col * (cabin.id === "first" ? 0.8 : 0.78);
  const seatH = Math.min(col * (cabin.id === "first" ? 0.62 : 0.84), cabin.id === "first" ? 56 : 46);
  const aisle = Math.max(14, seatH * 0.55);
  const byId = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  const step = rows.length > 20 ? 2 : 1;

  return (
    <div ref={wrap} className="w-[min(94vw,1280px)]">
      {avail > 0 && (
        <div className="relative mx-auto" style={{ width: rows.length * col + 150 }}>
          {/* row numbers */}
          <div className="mb-2 flex pl-[70px] font-mono text-[10px] text-ivory/70">
            {rows.map((r, i) => (
              <span key={r} style={{ width: col }} className="text-center">
                {i % step === 0 ? r : ""}
              </span>
            ))}
          </div>
          <div
            className="relative flex items-center rounded-l-[999px] rounded-r-[48px] border-[3px] border-[#e3d3b9] bg-gradient-to-b from-[#f2eadc] via-[#ece2d1] to-[#e4d7c2] py-4 pl-[70px] pr-[80px] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.65),inset_0_2px_0_rgba(255,255,255,0.6)]"
          >
            <span className="absolute left-6 top-1/2 h-[26%] w-5 -translate-y-1/2 rounded bg-[#c7ad86]/70" />
            <div className="flex flex-col">
              {cabin.letters.map((letter, li) =>
                letter ? (
                  <div key={letter} className="flex" style={{ height: seatH + 6 }}>
                    {rows.map((row) => {
                      const s = byId.get(`${row}${letter}`)!;
                      return (
                        <div key={row} className="grid place-items-center" style={{ width: col }}>
                          <SeatButton
                            seat={s}
                            cabin={cabin}
                            selected={mine.has(`${cabin.id}:${s.id}`)}
                            size={{ w: seatW, h: seatH }}
                            vertical={false}
                            onPick={onPick}
                            setHover={setHover}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div key={`aisle${li}`} className="relative" style={{ height: aisle }}>
                    <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[#c9a46f]/70 to-transparent" />
                  </div>
                )
              )}
            </div>
            {/* letters */}
            <div className="absolute right-5 top-4 flex flex-col font-mono text-[10px] text-midnight/55">
              {cabin.letters.map((l, i) =>
                l ? (
                  <span key={l} className="grid place-items-center" style={{ height: seatH + 6 }}>
                    {l}
                  </span>
                ) : (
                  <span key={i} style={{ height: aisle }} />
                )
              )}
            </div>
          </div>
          <div className="mt-3 flex justify-between px-4 font-mono text-[10px] text-ivory/55">
            <span>← Tail</span>
            <span>A side · sunset windows ↑</span>
            <span>Nose →</span>
          </div>
        </div>
      )}
    </div>
  );
}

function VerticalMap({ cabin, seats, mine, onPick, setHover }: MapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const avail = useElementWidth(wrap);
  const lanes = cabin.letters.map((l) => (l ? 1 : 0.5));
  const units = lanes.reduce((a, b) => a + b, 0);
  const col = Math.min(MAX_COL[cabin.id] * 1.4, (avail - 56) / units);
  const seatW = col * 0.84;
  const seatH = cabin.id === "first" ? col * 1.1 : col * 0.84;
  const byId = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);
  return (
    <div ref={wrap} className="w-[min(92vw,420px)]">
      {avail > 0 && (
        <div className="no-scrollbar max-h-[56svh] overflow-y-auto overscroll-contain rounded-t-[140px] rounded-b-[28px] border-[3px] border-[#e3d3b9] bg-gradient-to-r from-[#f2eadc] via-[#ece2d1] to-[#e4d7c2] px-7 pb-6 pt-14 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]">
          <div className="mb-2 flex font-mono text-[10px] text-midnight/50">
            {cabin.letters.map((l, i) => (
              <span key={i} className="text-center" style={{ width: (l ? 1 : 0.5) * col }}>
                {l}
              </span>
            ))}
          </div>
          {cabin.rows.map((row) => (
            <div key={row} className="relative flex items-center" style={{ height: seatH + 8 }}>
              {cabin.letters.map((l, i) =>
                l ? (
                  <div key={l} className="grid place-items-center" style={{ width: col }}>
                    <SeatButton
                      seat={byId.get(`${row}${l}`)!}
                      cabin={cabin}
                      selected={mine.has(`${cabin.id}:${row}${l}`)}
                      size={{ w: seatW, h: seatH }}
                      vertical
                      onPick={onPick}
                      setHover={setHover}
                    />
                  </div>
                ) : (
                  <span key={i} className="text-center font-mono text-[9px] text-midnight/40" style={{ width: col * 0.5 }}>
                    {i === cabin.letters.indexOf("") ? row : ""}
                  </span>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ObservatorySuite({
  seat,
  selected,
  onPick,
  setHover,
}: {
  seat: Seat;
  selected: boolean;
  onPick: MapProps["onPick"];
  setHover: MapProps["setHover"];
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label="The Observatory suite, upper deck, 24,000 US dollars"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover({ seat, rect: e.currentTarget.getBoundingClientRect() })}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => onPick(seat, e.currentTarget)}
      className={`group relative grid aspect-square w-[min(72vw,340px)] place-items-center rounded-full border-2 transition-all duration-500 ${
        selected ? "border-ember shadow-[0_0_0_8px_rgba(217,133,96,0.2),0_0_80px_rgba(217,133,96,0.45)]" : "border-champagne/70 hover:border-champagne"
      }`}
      style={{
        background:
          "radial-gradient(circle at 50% 40%, rgba(121,98,126,0.55), transparent 55%), radial-gradient(circle at 50% 50%, #18204a, #0b1020 70%)",
      }}
    >
      <Stars />
      <span className="relative text-center">
        <span className="eyebrow block text-[9px] text-champagne/80">Upper deck · one per flight</span>
        <span className="mt-2 block font-serif text-5xl">
          The <span className="italic text-champagne">Suite</span>
        </span>
        <span className="mt-2 block font-mono text-sm text-ember">USD {usd(seat.price)}</span>
        <span className="mt-4 inline-block rounded-full border border-ivory/20 px-3 py-1 text-[11px] text-ivory/80 transition-colors group-hover:bg-ivory/10">
          {selected ? "Reserved for you · tap to release" : "Tap to hold the dome"}
        </span>
      </span>
    </button>
  );
}

function Stars() {
  const stars = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        const a = i * 2.399963;
        const r = Math.sqrt((i + 0.5) / 70) * 46;
        return { x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r, s: ((i * 7) % 3) + 1, d: (i % 9) * 0.4 };
      }),
    []
  );
  return (
    <span className="absolute inset-0 overflow-hidden rounded-full">
      {stars.map((s, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-ivory animate-pulse"
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: 0.35 + (s.s - 1) * 0.25, animationDelay: `${s.d}s`, animationDuration: "3.2s" }}
        />
      ))}
    </span>
  );
}

function SeatCard({ hover, mine }: { hover: Hover; mine: boolean }) {
  if (typeof window === "undefined") return null;
  const seat = hover?.seat;
  const cabin = seat ? getCabin(seat.cabin) : null;
  const W = 264;
  let left = 0;
  let top = 0;
  let below = false;
  if (hover) {
    left = Math.min(Math.max(hover.rect.left + hover.rect.width / 2 - W / 2, 10), window.innerWidth - W - 10);
    top = hover.rect.top - 12;
    below = top < 210;
    if (below) top = hover.rect.bottom + 12;
  }
  return (
    <AnimatePresence>
      {seat && cabin && (
        <motion.div
          key={seat.id}
          initial={{ opacity: 0, y: below ? -6 : 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className={`glass-light pointer-events-none fixed z-40 flex rounded-xl ${below ? "" : "-translate-y-full"}`}
          style={{ left, top, width: W }}
          role="status"
        >
          <div className="flex w-full flex-col">
            <div className="flex">
              <div className="flex-1 px-4 pb-2.5 pt-3.5">
                <div className="eyebrow text-[8px] text-midnight/50">
                  {cabin.short} · {seat.cabin === "observatory" ? "upper deck" : `row ${seat.row} · ${seat.position}`}
                </div>
                <div className="mt-1 font-serif text-[28px] leading-none">{seat.cabin === "observatory" ? "The Suite" : `Seat ${seat.id}`}</div>
              </div>
              <div className="flex flex-col items-end justify-center rounded-tr-xl border-l border-midnight/10 bg-[#f3e1d2] px-3.5">
                <span className="eyebrow text-[8px] text-midnight/45">USD</span>
                <span className={`font-mono text-lg ${seat.status === "taken" ? "text-midnight/35 line-through" : "text-ember"}`}>{usd(seat.price)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-midnight/10 px-4 py-2 text-[10.5px] text-midnight/65">
              <span className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${mine ? "bg-ember" : seat.status === "taken" ? "bg-rose-500" : "bg-emerald-600"}`} />
                {mine ? "Selected" : seat.status === "taken" ? "Unavailable" : "Available"}
                {seat.note ? <span className="text-midnight/45">· {seat.note}</span> : null}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-midnight/45">
                {mine ? "Click to release" : seat.status === "taken" ? "Taken" : "Click to select"}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

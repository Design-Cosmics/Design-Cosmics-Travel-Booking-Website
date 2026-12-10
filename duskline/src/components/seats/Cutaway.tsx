"use client";

import { memo, useMemo } from "react";
import { CABINS, countOpen, getSeatMap, type CabinId, type Flight, type Seat } from "@/lib/api";
import { CUTAWAY } from "@/lib/journey";

const W = CUTAWAY.svgW;
const H = CUTAWAY.svgH;
const PAD_Y = 12;

const SEAT_FILL: Record<CabinId, { open: string; taken: string }> = {
  economy: { open: "#ddd3c2", taken: "#1e2654" },
  premium: { open: "#c88656", taken: "#1e2654" },
  first: { open: "#f6f0e6", taken: "#1e2654" },
  observatory: { open: "#1e2654", taken: "#1e2654" },
};

function CabinSeats({ cabin, seats, selected }: { cabin: (typeof CABINS)[number]; seats: Seat[]; selected: Set<string> }) {
  const [a, b] = cabin.span;
  const x0 = a * W;
  const x1 = b * W;
  const rows = [...cabin.rows].reverse(); // tail (left) → nose (right)
  const cw = (x1 - x0) / rows.length;
  const lanes = cabin.letters.map((l) => (l ? 1 : 0.6));
  const total = lanes.reduce((s, v) => s + v, 0);
  const unit = (H - PAD_Y * 2) / total;
  const laneY: number[] = [];
  let y = PAD_Y;
  for (const l of lanes) {
    laneY.push(y);
    y += l * unit;
  }
  const byId = new Map(seats.map((s) => [s.id, s]));
  const fill = SEAT_FILL[cabin.id];
  const isFirst = cabin.id === "first";
  return (
    <g>
      {rows.map((row, ri) =>
        cabin.letters.map((letter, li) => {
          if (!letter) return null;
          const s = byId.get(`${row}${letter}`);
          if (!s) return null;
          const sx = x0 + ri * cw + cw * (isFirst ? 0.12 : 0.16);
          const sw = cw * (isFirst ? 0.76 : 0.66);
          const sh = unit * (isFirst ? 0.86 : 0.74);
          const sy = laneY[li] + (unit - sh) / 2;
          const mine = selected.has(`${cabin.id}:${s.id}`);
          return (
            <rect
              key={s.id}
              x={sx}
              y={sy}
              width={sw}
              height={sh}
              rx={Math.min(sw, sh) * 0.22}
              fill={mine ? "#e0875e" : s.status === "taken" ? fill.taken : fill.open}
              stroke={isFirst ? "#b8976d" : "none"}
              strokeWidth={isFirst ? 0.8 : 0}
            />
          );
        })
      )}
    </g>
  );
}

function Observatory() {
  const [a, b] = CABINS[3].span;
  const cx = ((a + b) / 2) * W;
  const r = H * 0.36;
  const stars = Array.from({ length: 26 }, (_, i) => {
    const t = i * 2.399;
    const rr = Math.sqrt((i + 0.5) / 26) * r * 0.82;
    return { x: cx + Math.cos(t) * rr, y: H / 2 + Math.sin(t) * rr, s: (i % 4) * 0.25 + 0.5 };
  });
  return (
    <g>
      <circle cx={cx} cy={H / 2} r={r + 6} fill="none" stroke="#c9a46f" strokeWidth={1.2} opacity={0.8} />
      <circle cx={cx} cy={H / 2} r={r} fill="#141b3d" />
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#f4efe8" opacity={0.85} />
      ))}
      <circle cx={cx + r + 14} cy={H / 2} r={3} fill="#d6b58a" />
    </g>
  );
}

export const CutawaySvg = memo(function CutawaySvg({ flight, selected }: { flight: Flight; selected: Set<string> }) {
  const maps = useMemo(
    () => Object.fromEntries(CABINS.map((c) => [c.id, getSeatMap(flight, c.id)])) as Record<CabinId, Seat[]>,
    [flight]
  );
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block">
      <defs>
        <linearGradient id="floor" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#f1e9db" />
          <stop offset="0.5" stopColor="#ebe1cf" />
          <stop offset="1" stopColor="#e2d6c1" />
        </linearGradient>
      </defs>
      <rect x={1} y={1} width={W - 2} height={H - 2} rx={H / 2} fill="url(#floor)" stroke="#c9a46f" strokeWidth={2} />
      {/* galleys & lavatories between cabins */}
      {CABINS.slice(0, 3).map((c) => {
        const gx = c.span[1] * W + 2;
        const gw = 14;
        return (
          <g key={c.id}>
            <rect x={gx} y={H * 0.12} width={gw} height={H * 0.2} rx={2} fill="#cdb28a" opacity={0.75} />
            <rect x={gx} y={H * 0.68} width={gw} height={H * 0.2} rx={2} fill="#cdb28a" opacity={0.75} />
          </g>
        );
      })}
      <rect x={6} y={H * 0.38} width={14} height={H * 0.24} rx={2} fill="#b99b72" opacity={0.7} />
      {CABINS.slice(0, 3).map((c) => (
        <CabinSeats key={c.id} cabin={c} seats={maps[c.id]} selected={selected} />
      ))}
      <Observatory />
    </svg>
  );
});

export function useOpenCounts(flight: Flight) {
  return useMemo(
    () => Object.fromEntries(CABINS.map((c) => [c.id, countOpen(getSeatMap(flight, c.id))])) as Record<CabinId, number>,
    [flight]
  );
}

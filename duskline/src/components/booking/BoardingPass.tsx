"use client";

import { Plane } from "lucide-react";
import { getAirport, type Cabin, type Flight, type Seat } from "@/lib/api";
import { dayMonth, duration, usd } from "@/lib/format";

type Props = {
  flight: Flight;
  cabin: Cabin;
  seats: Seat[];
  passenger: string;
  price: number;
  compact?: boolean;
};

const Label = ({ children }: { children: React.ReactNode }) => (
  <span className="eyebrow block text-[8.5px] text-ivory/40">{children}</span>
);

export function BoardingPass({ flight, cabin, seats, passenger, price, compact }: Props) {
  const o = getAirport(flight.origin);
  const d = getAirport(flight.destination);
  const seat = seats[0];
  const seatLabel = !seat ? "—" : seat.cabin === "observatory" ? "Suite" : seats.map((s) => s.id).join(" · ");
  const seatSub = !seat
    ? "Choose on the map"
    : seat.cabin === "observatory"
      ? "Upper deck · star dome · one per flight"
      : `${seat.position[0].toUpperCase()}${seat.position.slice(1)} · row ${seat.row}`;
  const sunset = !seat ? "—" : seat.cabin === "observatory" ? "Overhead" : seat.note === "sunset side" ? "Your window" : "Across the aisle";

  return (
    <div className={`relative flex w-full flex-col overflow-hidden rounded-2xl text-ivory sm:flex-row ${compact ? "" : "max-w-[640px]"}`}>
      {/* main */}
      <div className="glass relative flex-1 rounded-2xl p-5 sm:rounded-r-none sm:border-r-0 md:p-6">
        <div className="flex items-center justify-between">
          <span className="eyebrow text-[9px] text-ivory/60">✦ Duskline · Boarding pass</span>
          <span className="rounded-full bg-ember px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-midnight">{cabin.short}</span>
        </div>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <div className="font-serif text-[clamp(40px,5vw,60px)] leading-none">{o.code}</div>
            <div className="mt-1 text-[11px] text-ivory/55">
              {o.city} · {flight.depart}
            </div>
          </div>
          <div className="relative mb-6 flex-1">
            <svg viewBox="0 0 200 30" className="h-6 w-full" preserveAspectRatio="none" aria-hidden>
              <path d="M2 26 Q100 -6 198 26" fill="none" stroke="currentColor" strokeDasharray="2 4" className="text-ivory/35" />
            </svg>
            <Plane className="absolute left-1/2 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1 rotate-45 text-ember" />
            <div className="mt-1 text-center font-mono text-[9.5px] text-ivory/45">{duration(flight.durationMin)}</div>
          </div>
          <div className="text-right">
            <div className="font-serif text-[clamp(40px,5vw,60px)] leading-none">{d.code}</div>
            <div className="mt-1 text-[11px] text-ivory/55">
              {d.city} · {flight.arrive}
              {flight.arriveDayOffset > 0 ? ` +${flight.arriveDayOffset}` : ""}
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-x-4 gap-y-3 border-t border-dashed border-white/12 pt-4 font-mono text-[12px]">
          <div>
            <Label>Passenger</Label>
            <span className="block truncate">{passenger}</span>
          </div>
          <div>
            <Label>Flight</Label>
            {flight.number}
          </div>
          <div>
            <Label>Date</Label>
            {dayMonth(flight.date).toUpperCase()}
          </div>
          <div>
            <Label>Boards</Label>
            {flight.boards}
          </div>
          <div>
            <Label>Gate</Label>
            {flight.gate}
          </div>
          <div>
            <Label>Sunset</Label>
            {sunset}
          </div>
        </div>
      </div>
      {/* perforation */}
      <div className="relative hidden w-0 sm:block">
        <span className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full bg-ink" />
        <span className="absolute -bottom-2.5 -left-2.5 h-5 w-5 rounded-full bg-ink" />
        <span className="absolute inset-y-4 left-0 border-l border-dashed border-white/20" />
      </div>
      {/* stub */}
      <div className="glass relative flex flex-row items-center justify-between gap-4 rounded-2xl border-t-0 p-5 sm:w-[170px] sm:flex-col sm:items-start sm:rounded-l-none sm:border-l-0 sm:border-t md:p-6">
        <div>
          <Label>Seat</Label>
          <div className="mt-1 font-serif text-[clamp(36px,4vw,52px)] leading-none text-champagne">{seatLabel}</div>
          <div className="mt-1 max-w-[130px] text-[10.5px] leading-snug text-ivory/55">{seatSub}</div>
        </div>
        <div className="sm:w-full">
          <div className="font-mono text-[11px] text-ivory/50">
            USD <span className="text-base text-ivory">{usd(price)}</span>
          </div>
          <div className="barcode mt-3 hidden h-10 w-full text-ivory/80 sm:block" aria-hidden />
        </div>
      </div>
    </div>
  );
}

"use client";

import { ArrowRight } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { generateFlights, getAirport } from "@/lib/api";
import { duration } from "@/lib/format";
import { useBooking } from "@/store/booking";
import { scrollToY } from "@/lib/scroll";

const ROUTES: [string, string][] = [
  ["BOM", "LHR"],
  ["DXB", "JFK"],
  ["SIN", "SYD"],
  ["DEL", "CDG"],
  ["HND", "LAX"],
  ["LHR", "JFK"],
];

export function RoutesMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useBooking();
  return (
    <Dialog open={open} onClose={onClose} label="Evening routes">
      <p className="eyebrow text-ember">Evening routes</p>
      <h2 className="mt-3 font-serif text-4xl">Six cities, one hour of light.</h2>
      <ul className="mt-6 divide-y divide-white/[0.07]">
        {ROUTES.map(([o, d]) => {
          const f = generateFlights(o, d, state.departDate)[0];
          return (
            <li key={o + d}>
              <button
                onClick={() => {
                  dispatch({ type: "route", origin: o, destination: d });
                  dispatch({ type: "flight", flight: f });
                  onClose();
                  scrollToY(0);
                }}
                className="group flex w-full items-center justify-between py-3.5 text-left"
              >
                <span>
                  <span className="font-serif text-2xl">
                    {getAirport(o).city} <span className="italic text-champagne">to</span> {getAirport(d).city}
                  </span>
                  <span className="block font-mono text-[10.5px] text-ivory/45">
                    {o} {f.depart} → {d} {f.arrive} · {duration(f.durationMin)}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-ivory/40 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ember" />
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

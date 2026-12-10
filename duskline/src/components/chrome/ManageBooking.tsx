"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { Reservation } from "@/lib/api";
import { loadReservations } from "@/lib/reservations";
import { dayMonth, money } from "@/lib/format";

export function ManageBooking({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [ref, setRef] = useState("");
  const [name, setName] = useState("");
  const [found, setFound] = useState<Reservation | null | undefined>(undefined);

  const lookup = () => {
    const r = loadReservations().find(
      (x) =>
        x.reference === ref.trim().toUpperCase() &&
        x.request.passengers.some((p) => p.lastName.trim().toLowerCase() === name.trim().toLowerCase())
    );
    setFound(r ?? null);
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose();
        setFound(undefined);
      }}
      label="Manage booking"
    >
      <p className="eyebrow text-ember">Manage booking</p>
      <h2 className="mt-3 font-serif text-4xl">Find your evening.</h2>
      <p className="mt-2 text-sm text-ivory/60">Demo bookings made in this browser session can be looked up here.</p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <label className="block">
          <span className="eyebrow text-[9px] text-ivory/45">Booking reference</span>
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            maxLength={6}
            required
            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 font-mono uppercase tracking-[0.3em] outline-none focus:border-champagne/50"
          />
        </label>
        <label className="block">
          <span className="eyebrow text-[9px] text-ivory/45">Last name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 outline-none focus:border-champagne/50"
          />
        </label>
        <button className="btn-ember mt-2 w-full rounded-full py-2.5 text-sm font-medium">Look up</button>
      </form>
      {found === null && <p className="mt-4 text-sm text-ember">No demo booking matches those details.</p>}
      {found && (
        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm">
          <div className="flex justify-between font-mono text-xs text-ivory/60">
            <span>{found.reference}</span>
            <span>{found.request.flight.number}</span>
          </div>
          <div className="mt-2 font-serif text-2xl">
            {found.request.flight.origin} → {found.request.flight.destination}
          </div>
          <div className="mt-1 text-ivory/60">
            {dayMonth(found.request.flight.date)} · {found.request.flight.depart} · seats {found.request.seats.map((s) => s.id).join(", ")}
          </div>
          <div className="mt-2 font-mono text-champagne">{money(found.request.total)}</div>
        </div>
      )}
    </Dialog>
  );
}

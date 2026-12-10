"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, Check } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { AIRPORTS, CABINS, getAirport, type CabinId } from "@/lib/api";
import { dayMonth, MONTHS, parseISO, toISO, WEEKDAYS } from "@/lib/format";
import type { Pax } from "@/store/booking";

const label = "eyebrow text-[9px] text-ivory/45";

function FieldButton({
  title,
  main,
  sub,
  onClick,
  open,
}: {
  title: string;
  main: string;
  sub: string;
  onClick: () => void;
  open: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`group w-full rounded-lg px-3 py-2 text-left md:py-2.5 transition-colors duration-300 hover:bg-white/[0.05] ${
        open ? "bg-white/[0.07]" : ""
      }`}
    >
      <span className={label}>{title}</span>
      <span className="mt-1 block font-serif text-[22px] leading-none tracking-tight text-ivory md:text-[26px]">{main}</span>
      <span className="mt-1 block truncate text-[11px] text-ivory/50">{sub}</span>
    </button>
  );
}

export function AirportField({
  title,
  value,
  exclude,
  onChange,
}: {
  title: string;
  value: string;
  exclude?: string;
  onChange: (code: string) => void;
}) {
  const [q, setQ] = useState("");
  const a = getAirport(value);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return AIRPORTS.filter(
      (x) =>
        x.code !== exclude &&
        (!s || x.code.toLowerCase().includes(s) || x.city.toLowerCase().includes(s) || x.name.toLowerCase().includes(s))
    );
  }, [q, exclude]);
  return (
    <Popover
      label={`${title} airport`}
      width={320}
      trigger={({ open, toggle }) => (
        <FieldButton title={title} main={a.code} sub={a.city === "London" ? "London Heathrow" : a.city} onClick={toggle} open={open} />
      )}
    >
      {(close) => (
        <div>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="City or airport"
            className="mb-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none placeholder:text-ivory/35 focus:border-champagne/50"
          />
          <ul className="no-scrollbar max-h-64 overflow-auto">
            {list.map((x) => (
              <li key={x.code}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(x.code);
                    setQ("");
                    close();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-white/[0.06]"
                >
                  <span className="w-10 font-mono text-xs text-champagne">{x.code}</span>
                  <span className="flex-1">
                    <span className="block text-sm">{x.city}</span>
                    <span className="block text-[11px] text-ivory/45">{x.name}</span>
                  </span>
                  {x.code === value && <Check className="h-4 w-4 text-ember" />}
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-2 py-3 text-sm text-ivory/50">No Duskline routes match.</li>}
          </ul>
        </div>
      )}
    </Popover>
  );
}

function Calendar({
  value,
  min,
  onPick,
}: {
  value: string | null;
  min: string;
  onPick: (iso: string) => void;
}) {
  const start = parseISO(value ?? min);
  const [view, setView] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const days = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const cells: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= count; d++) cells.push(toISO(new Date(view.getFullYear(), view.getMonth(), d)));
    return cells;
  }, [view]);
  const shift = (n: number) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1));
  const canPrev = toISO(new Date(view.getFullYear(), view.getMonth(), 0)) >= min;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!canPrev}
          onClick={() => shift(-1)}
          className="rounded-full p-1.5 hover:bg-white/10 disabled:opacity-25"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-serif text-xl">
          {MONTHS[view.getMonth()]} {view.getFullYear()}
        </span>
        <button type="button" aria-label="Next month" onClick={() => shift(1)} className="rounded-full p-1.5 hover:bg-white/10">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span key={d} className="eyebrow pb-1 text-[9px] text-ivory/35">
            {d}
          </span>
        ))}
        {days.map((iso, i) =>
          iso ? (
            <button
              key={iso}
              type="button"
              disabled={iso < min}
              onClick={() => onPick(iso)}
              className={`aspect-square rounded-md text-sm transition-colors ${
                iso === value
                  ? "bg-ember text-midnight"
                  : "hover:bg-white/10 disabled:text-ivory/20 disabled:hover:bg-transparent"
              }`}
            >
              {parseISO(iso).getDate()}
            </button>
          ) : (
            <span key={`e${i}`} />
          )
        )}
      </div>
      <p className="mt-3 text-[11px] text-ivory/45">Every departure leaves within an hour of local sunset.</p>
    </div>
  );
}

export function DateField({
  title,
  value,
  min,
  optional,
  onChange,
}: {
  title: string;
  value: string | null;
  min: string;
  optional?: boolean;
  onChange: (iso: string | null) => void;
}) {
  return (
    <Popover
      label={`${title} date`}
      width={300}
      trigger={({ open, toggle }) => (
        <FieldButton
          title={title}
          main={value ? dayMonth(value) : "One way"}
          sub={value ? WEEKDAYS[parseISO(value).getDay()] + " · evening" : "Add a return"}
          onClick={toggle}
          open={open}
        />
      )}
    >
      {(close) => (
        <div>
          <Calendar
            value={value}
            min={min}
            onPick={(iso) => {
              onChange(iso);
              close();
            }}
          />
          {optional && value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                close();
              }}
              className="mt-3 w-full rounded-lg border border-white/10 py-2 text-xs text-ivory/70 hover:bg-white/5"
            >
              Make it one way
            </button>
          )}
        </div>
      )}
    </Popover>
  );
}

function Stepper({ value, min, max, onChange, name }: { value: number; min: number; max: number; onChange: (n: number) => void; name: string }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`Fewer ${name}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="grid h-8 w-8 place-items-center rounded-full border border-white/15 hover:bg-white/10 disabled:opacity-25"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-4 text-center font-mono text-sm">{value}</span>
      <button
        type="button"
        aria-label={`More ${name}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="grid h-8 w-8 place-items-center rounded-full border border-white/15 hover:bg-white/10 disabled:opacity-25"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function GuestsField({ value, onChange }: { value: Pax; onChange: (p: Pax) => void }) {
  const total = value.adults + value.children;
  const sub = [`${value.adults} Adult${value.adults > 1 ? "s" : ""}`, value.children ? `${value.children} Child${value.children > 1 ? "ren" : ""}` : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <Popover
      label="Guests"
      width={280}
      trigger={({ open, toggle }) => <FieldButton title="Guests" main={String(total)} sub={sub} onClick={toggle} open={open} />}
    >
      {() => (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm">Adults</div>
              <div className="text-[11px] text-ivory/45">12 years and over</div>
            </div>
            <Stepper name="adults" value={value.adults} min={1} max={9 - value.children} onChange={(n) => onChange({ ...value, adults: n })} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm">Children</div>
              <div className="text-[11px] text-ivory/45">2 – 11 years</div>
            </div>
            <Stepper name="children" value={value.children} min={0} max={9 - value.adults} onChange={(n) => onChange({ ...value, children: n })} />
          </div>
          <p className="text-[11px] text-ivory/45">Up to nine guests per booking. The Observatory hosts two.</p>
        </div>
      )}
    </Popover>
  );
}

export function CabinField({ value, onChange }: { value: CabinId; onChange: (c: CabinId) => void }) {
  const cabin = CABINS.find((c) => c.id === value)!;
  return (
    <Popover
      label="Cabin class"
      width={300}
      trigger={({ open, toggle }) => (
        <FieldButton title="Cabin" main={cabin.short} sub={`${cabin.layout} · from $${cabin.from.toLocaleString()}`} onClick={toggle} open={open} />
      )}
    >
      {(close) => (
        <ul className="space-y-1">
          {CABINS.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(c.id);
                  close();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-white/[0.06]"
              >
                <span>
                  <span className="eyebrow block text-[9px] text-ivory/40">
                    0{c.index} · {c.layout}
                  </span>
                  <span className="font-serif text-xl">{c.name}</span>
                </span>
                <span className="font-mono text-xs text-champagne">${c.from.toLocaleString()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}

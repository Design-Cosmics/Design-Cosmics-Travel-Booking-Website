"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { getCabin, type Seat } from "@/lib/api";
import { scrollToJourney } from "@/lib/scroll";
import { useBooking } from "@/store/booking";
import { VIEW_SCENES, WindowView, type ViewScene } from "./WindowView";

type Side = "left" | "right" | "centre";

function sideOf(seat: Seat): Side {
  const letters = getCabin(seat.cabin).letters;
  const i = letters.indexOf(seat.letter);
  const first = letters.indexOf("");
  const last = letters.lastIndexOf("");
  if (first < 0 || i < first) return "left";
  if (i > last) return "right";
  return "centre";
}

/** Port side (A) flies into the sunset, starboard (K) into the night. */
function defaultScene(seat: Seat | undefined): ViewScene {
  if (!seat) return "sunset";
  if (seat.cabin === "observatory") return "night";
  const s = sideOf(seat);
  return s === "left" ? "sunset" : s === "right" ? "night" : "sunrise";
}

function describe(seat: Seat | undefined) {
  if (!seat) return { label: "No seat chosen yet", note: "Port-side windows face the sunset on every Duskline departure." };
  if (seat.cabin === "observatory")
    return { label: "The Observatory · upper deck · star dome", note: "Under the glass dome, the whole sky is yours." };
  const side = sideOf(seat);
  const sideLabel = side === "left" ? "sunset side" : side === "right" ? "night side" : "centre section";
  const label = `Seat ${seat.id} · ${seat.position} · ${sideLabel}`;
  const note =
    seat.position === "window"
      ? "A window of your own."
      : side === "centre"
        ? "You'll see this across the aisle, from the centre section."
        : "You'll see this across the aisle, past your neighbour's window.";
  return { label, note };
}

/**
 * "Choose your view" — preview the sky from your seat's window.
 * Reads the first selected seat from the booking store. `compact` is the
 * variant that sits beside the boarding pass.
 */
export function ChooseYourView({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { state, dispatch } = useBooking();
  const seat = state.selectedSeats[0];
  const seatKey = seat ? `${seat.cabin}:${seat.id}` : "none";
  const recommended = defaultScene(seat);
  const [pick, setPick] = useState<{ key: string; scene: ViewScene } | null>(null);
  const scene = pick && pick.key === seatKey ? pick.scene : recommended;
  const { label, note } = describe(seat);
  const sceneInfo = VIEW_SCENES.find((s) => s.id === scene)!;

  const chooseSeat = async () => {
    await scrollToJourney(0.8);
    dispatch({ type: "seatMode", on: true });
  };

  const chips = (
    <div role="radiogroup" aria-label="Choose a view" className={`flex flex-wrap ${compact ? "gap-1.5" : "gap-2"}`}>
      {VIEW_SCENES.map((s) => {
        const on = s.id === scene;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setPick({ key: seatKey, scene: s.id })}
            className={`relative inline-flex items-center gap-1.5 rounded-full border font-mono uppercase transition-colors duration-500 ${
              compact ? "px-2.5 py-1 text-[9px] tracking-[0.18em]" : "px-3.5 py-1.5 text-[10px] tracking-[0.2em]"
            } ${on ? "border-champagne bg-champagne/15 text-ivory" : "border-ivory/15 text-ivory/55 hover:border-ivory/40 hover:text-ivory/85"}`}
          >
            {s.id === recommended && <span className="h-1 w-1 rounded-full bg-ember" aria-hidden />}
            {s.label}
          </button>
        );
      })}
    </div>
  );

  const cta = !seat && (
    <button
      type="button"
      onClick={chooseSeat}
      className="group inline-flex items-center gap-3 rounded-full border border-champagne/35 bg-ink/30 py-2 pl-4 pr-2 text-[12.5px] text-ivory backdrop-blur-md transition-colors duration-500 hover:border-ember hover:bg-ember/15"
    >
      Choose your seat
      <span className="grid h-6 w-6 place-items-center rounded-full bg-champagne/90 text-ink transition-colors duration-500 group-hover:bg-ember">
        <ArrowRight className="h-3 w-3" />
      </span>
    </button>
  );

  if (compact) {
    return (
      <div className={`grid grid-cols-[minmax(0,148px)_1fr] items-center gap-5 ${className}`}>
        <WindowView scene={scene} className="[&>figcaption]:hidden" />
        <div className="min-w-0">
          <p className="eyebrow text-champagne/80">Your view</p>
          <p className="mt-1.5 font-serif text-[22px] leading-[1.05] text-ivory">{sceneInfo.long}</p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ivory/60">{label}</p>
          <p className="mt-1 text-[12px] leading-snug text-ivory/50">{note}</p>
          <div className="mt-3">{chips}</div>
          {cta && <div className="mt-3">{cta}</div>}
          <p className="mt-3 font-mono text-[8.5px] uppercase tracking-[0.2em] text-ivory/35">
            Simulated preview — actual views vary with route, weather and season.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`grid items-center gap-10 md:grid-cols-[minmax(0,380px)_1fr] md:gap-16 ${className}`}>
      <WindowView scene={scene} className="mx-auto w-full max-w-[340px] md:max-w-none" />
      <div>
        <p className="eyebrow text-champagne/85">Choose your view</p>
        <h3 className="mt-3 font-serif text-[clamp(44px,5.5vw,76px)] leading-[0.9] text-ivory">
          The window, <em className="text-champagne">yours.</em>
        </h3>
        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.22em] text-ivory/75">{label}</p>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-ivory/60">{note}</p>
        <p className="mt-6 font-serif text-[26px] leading-none text-ivory/90">{sceneInfo.long}</p>
        <div className="mt-5">{chips}</div>
        <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.22em] text-ivory/35">
          <span className="mr-1.5 inline-block h-1 w-1 translate-y-[-2px] rounded-full bg-ember align-middle" />
          Recommended for your seat
        </p>
        {cta && <div className="mt-7">{cta}</div>}
      </div>
    </div>
  );
}

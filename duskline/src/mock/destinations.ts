/**
 * MOCK DATA — editorial copy for each city on the Duskline network.
 * Keyed by IATA code (see `./airports`). Lines, rituals and seat advice are
 * written for the demo; they are not travel guidance.
 */
export type DestinationStory = {
  /** One poetic line shown under the city name. */
  line: string;
  /** Three short "evening rituals" — what to do in the first golden hour. */
  rituals: [string, string, string];
  /** Which window to book for the best light on approach. */
  seat: { side: "Left" | "Right"; letters: string; why: string };
  /** Optional photo under /media/photos — only where one genuinely fits. */
  image?: string;
};

export const DESTINATIONS: Record<string, DestinationStory> = {
  BOM: {
    line: "The Arabian Sea folds the sun into the Queen's Necklace, one streetlight at a time.",
    rituals: ["Cutting chai on Marine Drive", "Sea breeze at Bandstand", "Late supper in Colaba"],
    seat: { side: "Right", letters: "F · K", why: "the coastline burns gold on the inbound turn" },
  },
  LHR: {
    line: "The Thames turns to hammered copper and the city lowers its voice.",
    rituals: ["Primrose Hill at last light", "A pint on the South Bank", "Night bus across Waterloo Bridge"],
    seat: { side: "Left", letters: "A · D", why: "the river and the City skyline slide by on approach" },
  },
  DXB: {
    line: "Dunes cool to violet while the towers keep the last of the light for themselves.",
    rituals: ["Abra across the Creek", "Spice souk as lamps come on", "Desert dinner under the first stars"],
    seat: { side: "Right", letters: "F · K", why: "the skyline lights up beside the descent" },
  },
  JFK: {
    line: "Manhattan catches fire in its glass, then lights ten thousand windows to answer.",
    rituals: ["Brooklyn Bridge walk west", "Martini in a midtown bar", "Late slice in the Village"],
    seat: { side: "Left", letters: "A · D", why: "the island glows across Jamaica Bay" },
  },
  CDG: {
    line: "The Seine holds the sky a little longer than it has to.",
    rituals: ["Pont des Arts at blue hour", "Apéritif on a terrace", "The tower's first sparkle"],
    seat: { side: "Right", letters: "F · K", why: "Paris spreads out to the south on the turn" },
  },
  SIN: {
    line: "Warm air, warm rain, and a harbour that lights itself like a stage.",
    rituals: ["Hawker supper at Lau Pa Sat", "The Gardens' night show", "Rooftop breeze over Marina Bay"],
    seat: { side: "Left", letters: "A · D", why: "ships at anchor glitter in the Strait" },
  },
  HND: {
    line: "Fuji in silhouette, the bay in neon, and quiet between the two.",
    rituals: ["Shibuya from above", "Izakaya under the tracks", "Last train back across the river"],
    seat: { side: "Right", letters: "F · K", why: "Fuji shows itself on clear evenings" },
  },
  DEL: {
    line: "Dust turns to gold over old domes, and the city exhales into the evening.",
    rituals: ["Lodhi Garden at dusk", "Chaat in Chandni Chowk", "Qawwali at Nizamuddin"],
    seat: { side: "Left", letters: "A · D", why: "the haze glows rose over the river" },
  },
  SYD: {
    line: "The harbour goes pink, then indigo, and the sails take their turn to shine.",
    rituals: ["Ferry to Manly at sundown", "Oysters at the Quay", "Opera steps after dark"],
    seat: { side: "Left", letters: "A · D", why: "the harbour and bridge pass below on approach" },
  },
  LAX: {
    line: "The Pacific keeps the sun on a long string and lets it go slowly.",
    rituals: ["Santa Monica pier at sunset", "Tacos on the drive home", "Griffith lights from the ridge"],
    seat: { side: "Right", letters: "F · K", why: "the coast and the basin glow side by side" },
  },
};

export function getDestinationStory(code: string): DestinationStory | undefined {
  return DESTINATIONS[code];
}

/**
 * MOCK DATA — cabin catalogue for the Duskline demo aircraft.
 * Prices are illustrative one-way fares in USD.
 */
export type CabinId = "economy" | "premium" | "first" | "observatory";

export type Cabin = {
  id: CabinId;
  index: number;
  name: string;
  short: string;
  layout: string;
  from: number;
  /** Row numbers, listed from nose to tail. */
  rows: number[];
  /** Seat letters across the cabin; "" marks an aisle. */
  letters: string[];
  occupancy: number;
  image: string;
  blurb: string;
  features: string[];
  /** Cutaway position along the fuselage, 0 (tail) → 1 (nose). */
  span: [number, number];
};

const range = (a: number, b: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const CABINS: Cabin[] = [
  {
    id: "economy",
    index: 1,
    name: "Economy",
    short: "Economy",
    layout: "3-3-3",
    from: 640,
    rows: range(30, 62),
    letters: ["A", "B", "C", "", "D", "E", "F", "", "G", "H", "K"],
    occupancy: 0.55,
    image: "/media/photos/economy.jpg",
    blurb:
      "Navy wool, cognac headrests and a window for every third guest. The sunset is the same in every row.",
    features: ["31″ pitch", "13″ screen", "Cognac leather headrest"],
    span: [0.02, 0.47],
  },
  {
    id: "premium",
    index: 2,
    name: "Premium",
    short: "Premium",
    layout: "2-3-2",
    from: 1480,
    rows: range(14, 24),
    letters: ["A", "B", "", "D", "E", "F", "", "H", "K"],
    occupancy: 0.34,
    image: "/media/photos/premium.jpg",
    blurb:
      "A quieter cabin with deeper recline, walnut trim and a lamp of your own. Dinner is served as the light goes amber.",
    features: ["38″ pitch", "8″ recline", "Walnut side table"],
    span: [0.49, 0.67],
  },
  {
    id: "first",
    index: 3,
    name: "First Suite",
    short: "First",
    layout: "1-2-1",
    from: 6900,
    rows: range(1, 6),
    letters: ["A", "", "E", "F", "", "K"],
    occupancy: 0.5,
    image: "/media/photos/first.jpg",
    blurb:
      "A closing door, an 80-inch bed and a window that belongs to you alone. Every suite has direct aisle access.",
    features: ["80″ flat bed", "Closing door", "Dine on demand"],
    span: [0.69, 0.84],
  },
  {
    id: "observatory",
    index: 4,
    name: "The Observatory",
    short: "Observatory",
    layout: "One per flight",
    from: 24000,
    rows: [0],
    letters: ["S"],
    occupancy: 0,
    image: "/media/photos/lounge.jpg",
    blurb:
      "An upper-deck suite under a glass dome. Bedroom, lounge and the whole night sky, for one booking.",
    features: ["Glass star dome", "Private bedroom", "Lounge for two"],
    span: [0.86, 0.985],
  },
];

export const getCabin = (id: CabinId) => CABINS.find((c) => c.id === id)!;

/** The observatory sleeps two; other cabins follow the passenger count. */
export const OBSERVATORY_MAX_GUESTS = 2;

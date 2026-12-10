/**
 * MOCK DATA — The Dusk Menu
 * --------------------------------------------------------------------------
 * A tasting menu timed to the light outside the window, on a westbound
 * evening departure. Times are local to the origin and expressed both as a
 * clock string and as minutes after 18:00 so the UI can animate between them.
 * Replace with a real catering/menu endpoint when one exists.
 */

export type MenuIllustration = "coupe" | "spoon" | "cloche" | "tart" | "teapot" | "cup";

export type MenuMoment = {
  id: string;
  /** Roman numeral shown with the course. */
  numeral: string;
  /** Display clock, origin local time. */
  time: string;
  /** Minutes after 18:00 (may exceed 1440 for the next morning). */
  minutes: number;
  /** Altitude in feet; 0 = on the ground. */
  altitude: number;
  /** What the sky is doing. */
  sky: string;
  course: string;
  /** Italic accent word inside the course name (must appear in `course`). */
  accent: string;
  description: string;
  pairing: { kind: "Wine" | "Tea" | "Champagne" | "Coffee"; name: string };
  illustration: MenuIllustration;
  /** Optional still from /public/media/photos. */
  photo?: { src: string; alt: string };
};

export const DEPARTURE_MINUTES = 40; // 18:40
export const ARRIVAL_MINUTES = 790; // 07:10 next morning
export const BOARDING_MINUTES = 0; // timeline opens at 18:00

export const MENU: MenuMoment[] = [
  {
    id: "gate",
    numeral: "I",
    time: "18:15",
    minutes: 15,
    altitude: 0,
    sky: "Sun six degrees above the hangars",
    course: "Welcome at the gate",
    accent: "gate",
    description: "A chilled coupe as you step aboard, with warm gougères and Comté aged thirty months.",
    pairing: { kind: "Champagne", name: "Blanc de Blancs Grand Cru, 2015" },
    illustration: "coupe",
  },
  {
    id: "golden",
    numeral: "II",
    time: "19:25",
    minutes: 85,
    altitude: 31000,
    sky: "Golden hour, held — we chase it west",
    course: "Golden-hour amuse-bouche",
    accent: "Golden-hour",
    description: "Saffron custard, a single langoustine, and a leaf of nasturtium. Two bites, served as the cabin turns amber.",
    pairing: { kind: "Wine", name: "Chablis Premier Cru, Montée de Tonnerre" },
    illustration: "spoon",
    photo: { src: "/media/photos/detail-2.jpg", alt: "Cabin windows filled with low golden light at altitude" },
  },
  {
    id: "sunset",
    numeral: "III",
    time: "20:30",
    minutes: 150,
    altitude: 39000,
    sky: "The sun touches the cloud deck",
    course: "The sunset main",
    accent: "sunset",
    description: "Dry-aged duck, blood orange and burnt honey; or line-caught turbot with brown butter and sea herbs.",
    pairing: { kind: "Wine", name: "Pinot Noir, Central Otago, 2019" },
    illustration: "cloche",
    photo: { src: "/media/photos/window.jpg", alt: "The sun setting on the horizon beyond the wing, seen through a cabin window" },
  },
  {
    id: "violet",
    numeral: "IV",
    time: "21:40",
    minutes: 220,
    altitude: 41000,
    sky: "Civil twilight; Venus comes out first",
    course: "Violet-hour dessert",
    accent: "Violet-hour",
    description: "Blackcurrant and violet soufflé, crème fraîche ice cream, a thin shard of dark chocolate.",
    pairing: { kind: "Wine", name: "Sauternes, Château Coutet, 2011" },
    illustration: "tart",
  },
  {
    id: "midnight",
    numeral: "V",
    time: "00:30",
    minutes: 390,
    altitude: 41000,
    sky: "New moon; the Milky Way directly overhead",
    course: "Midnight tea under the stars",
    accent: "stars",
    description: "Served in the Observatory or at your seat: a pot of first-flush, shortbread, and the lights turned down.",
    pairing: { kind: "Tea", name: "Darjeeling first flush, Castleton estate" },
    illustration: "teapot",
  },
  {
    id: "dawn",
    numeral: "VI",
    time: "06:20",
    minutes: 740,
    altitude: 37000,
    sky: "Blue hour, then a thin gold seam to the east",
    course: "Breakfast at first light",
    accent: "first light",
    description: "Laminated croissant, cultured butter, apricot preserve; eggs any way the galley can manage at Mach 0.85.",
    pairing: { kind: "Coffee", name: "Single-origin filter, Huila, Colombia" },
    illustration: "cup",
  },
];

# Duskline

A cinematic booking experience for a fictional evening-only luxury airline.
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · GSAP ScrollTrigger · Framer Motion · React Three Fiber.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## The journey

| # | Section | File |
|---|---------|------|
| 1–3 | Hero + search, 3D aircraft fly-over, roof-off cutaway, seat map | `src/components/sections/Journey.tsx` |
| 4 | Cabin film (window-aperture transitions) | `src/components/sections/CabinFilm.tsx` |
| 5 | Interiors: window dolly + details mosaic | `src/components/sections/Interiors.tsx` |
| 6 | The Observatory: ascent, suite tabs, live Milky Way | `src/components/sections/Observatory.tsx` |
| 7 | Boarding pass, summary, demo reservation | `src/components/sections/Booking.tsx` |

### How the 3D flight works
- `three/Aircraft.tsx` builds the plane procedurally (parametric fuselage, swept wings, nacelles), so it is the same model at every angle.
- `three/Atmosphere.tsx` holds the dusk sky dome and the shader cloud sea. They share one sky function, so the horizon blends seamlessly.
- `three/FlightScene.tsx` drives the camera from scroll progress (hero → 3/4 → overhead → cabin zoom). Each frame it also projects the fuselage roof to screen space and writes a CSS `matrix()` onto the DOM cutaway (`seats/CutawayOverlay.tsx`). The SVG seat plan stays crisp, interactive and glued to the 3D plane, including the rotated portrait layout on phones.
- `lib/journey.ts` is the render-free channel between GSAP, the DOM and WebGL.

## Data: mock, and kept apart

All schedules, seat maps, fares and reservations come from `src/mock/*`. The UI imports them only through `src/lib/api.ts`, so a real airline/NDC backend replaces one file. No real reservation is made and no payment is taken. Demo bookings live in `sessionStorage` so "Manage booking" can find them.

## Imagery

- `public/media/photos/`: high-resolution (2560 px) photography from Unsplash under the Unsplash License, with 1280 px `-sm` versions. `CREDITS.md` in that folder lists each photographer and source. These photos are used for the cabin chapters, interior details, window dolly and booking backdrop.
- `public/hdri/dusk_1k.hdr`: Poly Haven `qwantani_dusk_2_puresky` (CC0). The aircraft's reflections come from it.
- `public/media/*.jpg`: stills cropped from the reference film. They're kept only where they show Duskline-specific spaces that no stock photo has: the navy and cognac economy seat inset, and the Observatory staircase, corridor, bedroom and dome. They're 1152 px wide, so they should be replaced with commissioned renders before launch.

The aircraft has no model file. `src/components/three/Airliner.tsx` builds it procedurally: an airfoil-section swept wing with raked tips and flex, lathe-turned nacelles, and a canvas-painted livery with windows, doors, cheatline, wordmark and a raked red tail cone, plus emissive and metal/roughness maps under a clear-coat shader. The cloud sea in `Atmosphere.tsx` is a shaded cumulus height field with billboard puffs for parallax.

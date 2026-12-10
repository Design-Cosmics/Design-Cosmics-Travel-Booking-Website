"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

const FlightCompanion = dynamic(() => import("@/components/three/FlightCompanion"), { ssr: false });

/** Page-wide 3D layer that flies the aircraft from section to section. */
export function FlightLayer() {
  return (
    <Suspense fallback={null}>
      <FlightCompanion />
    </Suspense>
  );
}

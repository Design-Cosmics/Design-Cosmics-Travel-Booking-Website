"use client";

import { useSyncExternalStore } from "react";
import { toISO } from "./format";

const noop = () => () => {};

/** Today's ISO date on the client; empty during prerender. */
export function useTodayISO() {
  return useSyncExternalStore(noop, () => toISO(new Date()), () => "");
}

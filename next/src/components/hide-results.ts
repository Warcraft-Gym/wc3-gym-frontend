"use client";
import { createContext, useContext, useSyncExternalStore } from "react";
import { hideResultsStored, storeHideResults } from "@/helpers/events.mjs";

/** The spoiler switch of the page around a result. `StageView`, `SeriesBox`, `FixtureSeries` and `EventResults`
 *  read it, so a page that offers no switch shows every result. The port of the Vue provide key. */
export const HIDE_RESULTS = createContext(false);

export const useHideResults = () => useContext(HIDE_RESULTS);

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// The reader's choice made in this page load, so the switch works where storage is blocked; null until they choose
let chosen: boolean | null = null;

/** The viewer's own choice and the writer for it, or the page's `byDefault` while they have made none. The key
 *  stays `hideResults`, and the server draws the default, so a page that hides by default never draws a result first. */
export function useHideResultsSwitch(byDefault = false) {
  const hidden = useSyncExternalStore(subscribe, () => chosen ?? hideResultsStored(undefined, byDefault), () => byDefault);
  const setHidden = (on: boolean) => {
    chosen = on;
    storeHideResults(on);
    listeners.forEach((listener) => listener());
  };
  return [hidden, setHidden] as const;
}

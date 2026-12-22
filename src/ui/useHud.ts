import { useSyncExternalStore } from "react";
import type { Match } from "../loop/match.ts";

/** Renders the caller about ten times a second, and at once when controls change. */
export function useHud(match: Match) {
  useSyncExternalStore(match.subscribe, match.version);
  return match.game;
}

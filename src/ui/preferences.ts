import { useEffect, useState } from "react";
import { setMuted } from "../audio.ts";
import { teams } from "../cities.ts";
import type { Difficulty } from "../game.ts";
import { createStore } from "../store.js";

export type Preferences = {
  muted: boolean;
  best: number;
  team: number;
  difficulty: Difficulty;
};
const defaults: Preferences = {
  muted: false,
  best: 0,
  team: 0,
  difficulty: "easy",
};

/** Cleans a saved value. The key and this shape are a contract with old saves. */
export function validatePreferences(value: {
  [K in keyof Preferences]?: unknown;
}): Preferences {
  return {
    difficulty:
      value.difficulty === "medium" || value.difficulty === "hard"
        ? value.difficulty
        : "easy",
    muted: value.muted === true,
    team: typeof value.team === "number" && teams[value.team] ? value.team : 0,
    best:
      typeof value.best === "number" && Number.isFinite(value.best)
        ? Math.max(0, value.best)
        : 0,
  };
}

/** Saved settings. Every change is stored and the sound follows `muted`. */
export function usePreferences() {
  const [store] = useState(() =>
    createStore(defaults, { validate: validatePreferences }),
  );
  const [saved, setSaved] = useState<Preferences>(() => store.load());
  useEffect(() => {
    setMuted(saved.muted);
    store.save(saved);
  }, [saved, store]);
  return {
    saved,
    change: (next: Partial<Preferences>) =>
      setSaved((now) => ({ ...now, ...next })),
    recordScore: (score: number) =>
      setSaved((now) => ({ ...now, best: Math.max(now.best, score) })),
  };
}

import { useEffect, useRef } from "react";
import type { Match } from "../loop/match.ts";
import type { MatchSheet } from "./Match.tsx";

const typing = "input, select, textarea, [contenteditable=true]";

/** Window-level input during a match: keys, lost pointers and interruptions. */
export function useMatchEvents(
  match: Match,
  state: {
    phase: "play" | "result";
    sheet: MatchSheet;
    error: string;
    openSheet: (sheet: MatchSheet) => void;
  },
) {
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const { input } = match;
    const hidden = () => {
      if (document.hidden && match.running) latest.current.openSheet("pause");
    };
    const blur = () => {
      if (match.running) latest.current.openSheet("pause");
      else input.reset();
    };
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const { phase, sheet, error, openSheet } = latest.current;
      // Native dialog focus, Tab, Enter, Space and Escape stay with the dialog.
      if (sheet || error) {
        if (event.key === "Escape" && event.repeat) event.preventDefault();
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "escape" && phase === "play" && !event.repeat) {
        event.preventDefault();
        openSheet("pause");
        return;
      }
      if (!match.running) return;
      if (key === "e" && !event.repeat && match.game.players[0].alive) {
        event.preventDefault();
        openSheet("powers");
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        (event.target.closest(typing) ||
          (key === " " && event.target.closest("button")))
      )
        return;
      if (input.pressKey(key, event.repeat)) event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      input.releaseKey(event.key.toLowerCase());
      if (
        event.key === " " &&
        match.running &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest("button, input, select, textarea")
        )
      )
        event.preventDefault();
    };
    // A button that turns disabled under a finger gets no pointerup of its own.
    // Without this, that finger stays "down" and every later kick is ignored.
    const release = (event: PointerEvent) =>
      input.releasePointer(event.pointerId);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("gameorientationchange", input.reset);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("gameorientationchange", input.reset);
    };
  }, [match]);
}

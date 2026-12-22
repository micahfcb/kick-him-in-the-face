import { useEffect } from "react";
import { voice } from "../voice.ts";

/** Ties the voice to the sound setting, the page and the results screen. */
export function useVoice(muted: boolean, result: string | null) {
  useEffect(() => voice.setMuted(muted), [muted]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) voice.stop();
    };
    // The kickoff tap comes too early when the browser has not listed its
    // voices yet. Later taps try again.
    window.addEventListener("pointerdown", voice.unlock);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pointerdown", voice.unlock);
      document.removeEventListener("visibilitychange", hidden);
      voice.stop();
    };
  }, []);
  useEffect(() => {
    if (!result) return;
    // The knockout line may still be playing. Wait a moment, then give up.
    let tries = 12;
    const timer = setInterval(() => {
      if (voice.say(result) || --tries === 0) clearInterval(timer);
    }, 350);
    return () => clearInterval(timer);
  }, [result]);
}

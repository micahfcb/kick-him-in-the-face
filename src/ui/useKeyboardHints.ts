import { useEffect, useState } from "react";

/** True when the player last used a mouse or a keyboard. */
export function useKeyboardHints() {
  const [hints, setHints] = useState(
    () => window.matchMedia("(any-pointer: fine)").matches,
  );
  useEffect(() => {
    const pointer = (event: PointerEvent) =>
      setHints(event.pointerType === "mouse");
    const key = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) setHints(true);
    };
    window.addEventListener("pointerdown", pointer);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", pointer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return hints;
}

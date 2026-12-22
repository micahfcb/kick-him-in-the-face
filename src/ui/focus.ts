import { keyboardInput } from "../buttonInput.ts";

/** Moves focus to a screen's main control. Touch and mouse keep no visible focus. */
export function focusMain(target: string | HTMLElement | null) {
  if (!keyboardInput()) {
    document.body.tabIndex = -1;
    document.body.focus({ preventScroll: true });
    return;
  }
  const element =
    typeof target === "string"
      ? document.querySelector<HTMLElement>(target)
      : target;
  element?.focus({ preventScroll: true });
}

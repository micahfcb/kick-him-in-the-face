import { createPart } from "./parts.ts";

// Each import() below is a separate download. The cover needs none of them.
export const pickerPart = createPart([() => import("../TeamPicker.tsx")]);
export const globePart = createPart([() => import("../Globe.tsx")]);
export const matchPart = createPart([
  () => import("../scene.ts"),
  () => import("./Match.tsx"),
]);

/** Fetches the later screens in the order a child reaches them. */
export async function loadLaterScreens() {
  await pickerPart.load();
  await globePart.load();
  await matchPart.load();
}

/** Runs `task` once the cover picture is visible and the browser is idle. */
export function whenCoverIsIdle(task: () => void) {
  let cancelled = false;
  let timer = 0;
  const run = () => {
    if (cancelled) return;
    cancelled = true;
    task();
  };
  const idle = () => {
    clearTimeout(timer);
    if (cancelled) return;
    // Safari has no requestIdleCallback.
    if ("requestIdleCallback" in window)
      requestIdleCallback(run, { timeout: 1000 });
    else timer = globalThis.setTimeout(run, 200) as unknown as number;
  };
  const cover = document.querySelector<HTMLImageElement>(".cover-art");
  if (!cover || cover.complete) idle();
  else {
    cover.addEventListener("load", idle, { once: true });
    cover.addEventListener("error", idle, { once: true });
    // A slow picture must not hold back the game.
    timer = window.setTimeout(idle, 4000);
  }
  return () => {
    cancelled = true;
    clearTimeout(timer);
    cover?.removeEventListener("load", idle);
    cover?.removeEventListener("error", idle);
  };
}

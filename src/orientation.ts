/** Landscape presentation without replacing the running game or opening fullscreen. */
export type QuarterTurn = 0 | 90 | -90;

export function normalizeAngle(angle: number) {
  return ((angle % 360) + 360) % 360;
}

function reportedAngle(device: Window) {
  return normalizeAngle(
    device.screen.orientation?.angle ?? device.orientation ?? 0,
  );
}

export function inverseTurn(x: number, y: number, turn: QuarterTurn) {
  if (turn === 90) return { x: y, y: -x };
  if (turn === -90) return { x: -y, y: x };
  return { x, y };
}

const controllers = new WeakMap<Window, ReturnType<typeof createOrientation>>();

export function presentationTurn(device: Window = window): QuarterTurn {
  const value = device.document?.documentElement.dataset.turn;
  return value === "90" ? 90 : value === "-90" ? -90 : 0;
}

export function logicalScreenAngle(device: Window = window) {
  return (
    controllers.get(device)?.angle() ??
    normalizeAngle(reportedAngle(device) + presentationTurn(device))
  );
}

export function createOrientation(device: Window = window) {
  const root = device.document.documentElement;
  const media = (query: string) => device.matchMedia?.(query).matches ?? false;
  const mobile = () =>
    device.navigator.maxTouchPoints > 0 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(device.navigator.userAgent) ||
    media("(any-pointer: coarse)") ||
    media("(display-mode: standalone)") ||
    (device.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;
  let logicalAngle = reportedAngle(device);
  let landscapeAngle: number | null = null;
  let turn: QuarterTurn = 0;
  let lastTurn: QuarterTurn = 90;
  let disposed = false;
  let locking = false;
  let attemptedLock = false;
  let frame = 0;
  let timers: number[] = [];

  function update(settled = false) {
    if (disposed) return;
    const previousAngle = logicalAngle;
    const previousTurn = turn;
    const angle = reportedAngle(device);
    const portrait = device.innerHeight > device.innerWidth;
    if (!mobile() || !portrait) {
      turn = 0;
      // Safari can deliver viewport and screen-angle changes in either order.
      // Keep the known landscape axis until the reported angle catches up.
      if (
        !mobile() ||
        landscapeAngle === null ||
        angle % 180 === landscapeAngle % 180 ||
        device.screen.orientation?.type?.startsWith("landscape") ||
        settled
      ) {
        landscapeAngle = logicalAngle = angle;
        if (angle === 90) lastTurn = 90;
        if (angle === 270) lastTurn = -90;
      }
    } else {
      if (landscapeAngle === null) landscapeAngle = normalizeAngle(angle + 90);
      const difference = normalizeAngle(landscapeAngle - angle);
      turn = difference === 90 ? 90 : difference === 270 ? -90 : lastTurn;
      lastTurn = turn;
      logicalAngle = landscapeAngle;
    }
    if (turn) root.dataset.turn = String(turn);
    else delete root.dataset.turn;
    if (turn !== previousTurn || logicalAngle !== previousAngle) {
      device.dispatchEvent(new Event("gameorientationchange"));
    }
  }

  function refresh() {
    update();
    device.cancelAnimationFrame(frame);
    for (const timer of timers) device.clearTimeout(timer);
    frame = device.requestAnimationFrame(() => update());
    timers = [100, 300, 700].map((delay) =>
      device.setTimeout(() => update(delay === 700), delay),
    );
  }

  function resume() {
    if (device.document.visibilityState !== "hidden") attemptedLock = false;
    refresh();
  }

  function requestLock() {
    if (!mobile() || disposed || locking || attemptedLock) return;
    const orientation = device.screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (!orientation?.lock) return;
    attemptedLock = true;
    locking = true;
    try {
      // Browsers may require installed mode or a user gesture. Never request fullscreen.
      Promise.resolve(orientation.lock("landscape"))
        .catch(() => {})
        .finally(() => {
          locking = false;
        });
    } catch {
      locking = false;
    }
  }

  const orientation = device.screen.orientation;
  device.addEventListener("resize", refresh);
  device.addEventListener("orientationchange", refresh);
  device.addEventListener("pageshow", resume);
  device.addEventListener("focus", resume);
  device.addEventListener("pointerdown", requestLock, {
    capture: true,
    passive: true,
  });
  device.addEventListener("keydown", requestLock, true);
  device.document.addEventListener("visibilitychange", resume);
  device.visualViewport?.addEventListener("resize", refresh);
  orientation?.addEventListener?.("change", refresh);
  refresh();
  const controller = {
    update,
    angle: () => logicalAngle,
    dispose() {
      disposed = true;
      device.cancelAnimationFrame(frame);
      for (const timer of timers) device.clearTimeout(timer);
      device.removeEventListener("resize", refresh);
      device.removeEventListener("orientationchange", refresh);
      device.removeEventListener("pageshow", resume);
      device.removeEventListener("focus", resume);
      device.removeEventListener("pointerdown", requestLock, true);
      device.removeEventListener("keydown", requestLock, true);
      device.document.removeEventListener("visibilitychange", resume);
      device.visualViewport?.removeEventListener("resize", refresh);
      orientation?.removeEventListener?.("change", refresh);
      if (controllers.get(device) === controller) controllers.delete(device);
    },
  };
  controllers.set(device, controller);
  return controller;
}

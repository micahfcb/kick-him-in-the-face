import { logicalScreenAngle } from "./orientation.ts";

export type SteerMode = "touch" | "waiting" | "tilt";

const rad = Math.PI / 180;

// Right edge down is a positive turn. Project gravity onto screen-right,
// including tablets whose natural orientation is already landscape.
export function lateral(beta: number, gamma: number, angle: number) {
  return (
    Math.cos(angle * rad) * Math.cos(beta * rad) * Math.sin(gamma * rad) +
    Math.sin(angle * rad) * Math.sin(beta * rad)
  );
}

export function turn(delta: number) {
  const input = Math.max(0, (Math.abs(delta) - 0.055) / 0.34);
  return Math.sign(delta) * Math.min(1, input);
}

type Sensor = { requestPermission?: () => Promise<string> };
type Sensors = { DeviceOrientationEvent?: Sensor; DeviceMotionEvent?: Sensor };

export function createSteering(
  onChange: (mode: SteerMode, message: string) => void,
  device: Window = window,
) {
  let generation = 0;
  let mode: SteerMode = "touch";
  let baseline: number | null = null;
  let angle: number | null = null;
  let filtered = 0;
  let lastSample = 0;
  let timeout: number | undefined;
  let usingOrientation = false;

  function cleanup() {
    generation++;
    device.clearTimeout(timeout);
    device.removeEventListener("deviceorientation", orientation);
    device.removeEventListener("devicemotion", motion);
    mode = "touch";
    baseline = angle = null;
    filtered = lastSample = 0;
    usingOrientation = false;
  }

  function disable(message = "") {
    cleanup();
    onChange(mode, message);
  }

  function sample(value: number, screenAngle: number) {
    if (!Number.isFinite(value) || mode === "touch") return;
    const now = performance.now();
    if (baseline === null || angle !== screenAngle || now - lastSample > 1000) {
      baseline = filtered = value;
      angle = screenAngle;
    }
    // Smooth the input over time, independent of sensor refresh rate.
    filtered +=
      (value - filtered) * (1 - Math.exp(-Math.max(1, now - lastSample) / 75));
    lastSample = now;
    if (mode === "waiting") {
      device.clearTimeout(timeout);
      mode = "tilt";
      onChange(mode, "");
    }
  }

  function rotation() {
    return logicalScreenAngle(device);
  }
  function orientation(event: DeviceOrientationEvent) {
    if (
      event.beta == null ||
      event.gamma == null ||
      !Number.isFinite(event.beta) ||
      !Number.isFinite(event.gamma)
    )
      return;
    if (!usingOrientation) baseline = null;
    usingOrientation = true;
    const a = rotation();
    sample(lateral(event.beta, event.gamma, a), a);
  }
  // Some tablets have an accelerometer but no orientation sensor.
  function motion(event: DeviceMotionEvent) {
    const g = event.accelerationIncludingGravity;
    if (usingOrientation || g?.x == null || g.y == null || g.z == null) return;
    const magnitude = Math.hypot(g.x, g.y, g.z);
    if (magnitude < 6 || magnitude > 14) return;
    const a = rotation();
    sample((g.y * Math.sin(a * rad) - g.x * Math.cos(a * rad)) / magnitude, a);
  }

  async function enable() {
    cleanup();
    const attempt = generation;
    const sensors = device as unknown as Sensors;
    const permission =
      sensors.DeviceOrientationEvent ?? sensors.DeviceMotionEvent;
    const unavailable = "No tilt here. Use touch.";
    if (!permission || !device.isSecureContext) return disable(unavailable);
    mode = "waiting";
    onChange(mode, "Hold steady…");
    try {
      // Call directly from the user's tap, before any asynchronous work.
      if (permission.requestPermission) {
        const result = await permission.requestPermission();
        if (attempt !== generation) return;
        if (result !== "granted") return disable("Tilt blocked. Use touch.");
      }
      device.addEventListener("deviceorientation", orientation);
      device.addEventListener("devicemotion", motion);
      timeout = device.setTimeout(() => disable(unavailable), 3200);
    } catch {
      if (attempt === generation) disable(unavailable);
    }
  }

  return {
    enable,
    disable: () => disable(),
    dispose: cleanup,
    center() {
      baseline = filtered;
    },
    read() {
      return mode === "tilt" &&
        baseline !== null &&
        performance.now() - lastSample < 700
        ? turn(filtered - baseline)
        : 0;
    },
  };
}

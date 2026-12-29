import type { Input } from "../game.ts";

export type Direction = { x: number; z: number };
/** An early Kick still counts when the ball arrives within this many seconds. */
export const KICK_BUFFER = 0.15;
const still = (): Direction => ({ x: 0, z: 0 });
const moveKeys = [
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "w",
  "a",
  "s",
  "d",
];

/**
 * Collects the pad, wheel, Kick button and keyboard into one simulation input.
 * Pointer and key events write here at once; the match loop reads it each frame.
 * A kick stays queued until a simulation step takes it, so a tap that starts and
 * ends between two frames still counts. Without a ball it waits KICK_BUFFER.
 */
export function createMatchInput() {
  const keys = new Set<string>();
  const listeners = new Set<() => void>();
  let pad: number | null = null;
  let button: number | null = null;
  let wheel = false;
  let direction = still();
  let kick = false;
  /** Seconds the kick has waited for a ball. The frame of the press is free. */
  let waited: number | null = null;
  let resets = 0;
  let wasHeld = false;
  let onDirection: ((direction: Direction) => void) | undefined;

  const held = () => button !== null || keys.has(" ");
  const queueKick = () => {
    kick = true;
    waited = null;
  };
  const typedDirection = () => ({
    x:
      Number(keys.has("arrowright") || keys.has("d")) -
      Number(keys.has("arrowleft") || keys.has("a")),
    z:
      Number(keys.has("arrowdown") || keys.has("s")) -
      Number(keys.has("arrowup") || keys.has("w")),
  });
  const point = (next: Direction) => {
    direction = next;
    onDirection?.(next);
  };
  /** Tells the Kick button when its held look changes. */
  const refresh = () => {
    if (wasHeld === held()) return;
    wasHeld = held();
    listeners.forEach((listener) => listener());
  };

  return {
    held,
    kickQueued: () => kick,
    /** Changes on every reset, so the steering wheel can start again. */
    resets: () => resets,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Moves the pad's thumb without a React render. */
    followDirection(listener: typeof onDirection) {
      onDirection = listener;
      listener?.(direction);
    },
    pressPad(pointer: number, next: Direction) {
      if (pad !== null) return false;
      pad = pointer;
      point(next);
      return true;
    },
    movePad(pointer: number, next: Direction) {
      if (pad === pointer) point(next);
    },
    turnWheel(next: Direction, holding: boolean) {
      wheel = holding;
      direction = next;
    },
    pressKick(pointer: number) {
      if (button !== null) return false;
      button = pointer;
      queueKick();
      refresh();
      return true;
    },
    /** A kick with no hold, from Enter on the focused button. */
    tapKick: queueKick,
    /** Ends whatever this finger was holding. Safe to call for any pointer. */
    releasePointer(pointer: number) {
      if (pad === pointer) {
        pad = null;
        point(still());
      }
      if (button === pointer) {
        button = null;
        refresh();
      }
    },
    /** Returns true when the match uses this key. */
    pressKey(key: string, repeat: boolean) {
      if (key !== " " && !moveKeys.includes(key)) return false;
      // Ignore the repeats of a key that was already down before a menu closed.
      if (repeat && !keys.has(key)) return true;
      keys.add(key);
      if (key === " " && !repeat) queueKick();
      refresh();
      return true;
    },
    releaseKey(key: string) {
      keys.delete(key);
      refresh();
    },
    reset() {
      keys.clear();
      pad = button = null;
      wheel = kick = false;
      point(still());
      wasHeld = false;
      resets++;
      listeners.forEach((listener) => listener());
    },
    /** The input for this frame. `tilt` is the turn, or null when tilt is off. */
    read(tilt: number | null, canChase: boolean): Input {
      const { x, z } = typedDirection();
      const length = Math.max(1, Math.hypot(x, z));
      const chase = canChase && held();
      const typed = x !== 0 || z !== 0;
      const auto = tilt !== null && !typed && pad === null && !wheel && !chase;
      return {
        kick,
        chase,
        auto,
        x: auto ? tilt : typed ? x / length : direction.x,
        z: auto ? -1 : typed ? z / length : direction.z,
      };
    },
    /** The player steers by hand right now. */
    steering() {
      const { x, z } = typedDirection();
      return pad !== null || wheel || x !== 0 || z !== 0;
    },
    /** Call when a step has taken the kick, or when it must not count. */
    dropKick() {
      kick = false;
    },
    /** A frame passed without a ball. Forgets the kick when the wait is over. */
    waitForBall(dt: number) {
      if (!kick) return;
      waited = waited === null ? 0 : waited + dt;
      if (waited > KICK_BUFFER) kick = false;
    },
  };
}
export type MatchInput = ReturnType<typeof createMatchInput>;

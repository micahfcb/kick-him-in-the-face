import * as T from "three";
import { cell, type Kit } from "./action-kit.ts";
import { boltWidth } from "./action-fx.ts";
import { atPixel, clearOfControls, findEdge, newSpot, onScreen, pixelAt } from "./edge.ts";
import type { Frame } from "./frame.ts";
import { swatch } from "./parts.ts";
import { playerAcross } from "./sight.ts";

const BOLT = 0.62,
  /** A mark waits this long for a free place beside the danger cues. */
  WAIT = 2,
  /** Room between two marks in pixels. */
  APART = 112,
  SIZE = 92;

/** Shows what the player's own power did, wherever it happened. Lightning that
 * strikes outside the view also strikes at the edge of the screen on that side.
 * The jersey of the rival stays there with an arrow that points at the place. */
export function strikesView(kit: Kit) {
  const list = Array.from({ length: 4 }, () => ({
    x: 0,
    z: 0,
    color: new T.Color(),
    lightning: false,
    /** The shield of the rival took the hit. */
    saved: false,
    /** Seconds since the hit, and since its mark first showed. */
    age: 99,
    seen: -1,
    time: 0,
    spot: newSpot(),
  }));
  type Strike = (typeof list)[number];
  const jersey = cell("jersey"),
    disc = cell("disc"),
    arrow = cell("arrow"),
    star = cell("star"),
    shield = cell("power-shield");
  const from = new T.Vector3(),
    to = new T.Vector3();
  const alive = (s: Strike) => s.age < WAIT + s.time && s.seen < s.time;

  /** Find the place of a mark. Outside the view it never stands at the player. */
  function settle(s: Strike, frame: Frame) {
    const { width } = frame,
      { spot } = s;
    findEdge(frame, s, spot);
    if (spot.inside) return;
    if (spot.behind) {
      const you = playerAcross(frame.camera) * width,
        side = spot.ax < 0 ? -1 : 1;
      if ((spot.x - you) * side < width * 0.24) spot.x = you + side * width * 0.24;
    }
    clearOfControls(frame, spot);
    for (const o of list) {
      if (o === s) break;
      if (alive(o) && Math.abs(o.spot.x - spot.x) < APART && Math.abs(o.spot.y - spot.y) < APART) spot.y = o.spot.y - APART;
    }
  }

  function bolt(s: Strike, frame: Frame) {
    const { x, y } = s.spot,
      t = s.age / BOLT,
      // It comes in from the side where the rival is.
      lean = s.spot.behind ? 0 : Math.sign(x - frame.width / 2) * 60;
    atPixel(frame, x, y - SIZE * 0.3, to, 0.93);
    atPixel(frame, x + lean, -30, from, 0.93);
    const unit = pixelAt(frame, frame.camera.position.distanceTo(to));
    kit.boltBetween(to, from, unit * 84 * boltWidth(t));
    kit.lights.glow(to.x, to.y, to.z, unit * 420, swatch("#8a63ff"), 0.6 * (1 - t));
  }

  function mark(s: Strike, frame: Frame) {
    const { spot } = s,
      { reduce, elapsed } = frame;
    const left = s.time - s.seen,
      pop = reduce ? 1 : Math.min(1, s.seen * 9, left * 6) * (1 + 0.25 * Math.max(0, 1 - s.seen * 5));
    // In the view it stands over the place, small, and outside at the edge.
    const size = SIZE * (spot.inside ? 0.72 : 1) * pop,
      y = spot.inside ? Math.max(150, spot.y - 74) : spot.y;
    const beat = reduce ? 0 : 5 * Math.max(0, Math.sin(elapsed * 9)),
      reach = size * 0.5 + 13 + beat;
    onScreen(kit, frame, arrow, spot.x + spot.ax * reach, y + spot.ay * reach, 42 * pop, Math.atan2(-spot.ax, -spot.ay), swatch("#ffd23e"));
    onScreen(kit, frame, disc, spot.x, y, size, 0, swatch(s.lightning ? "#7a4dff" : "#2f7df0"));
    onScreen(kit, frame, jersey, spot.x, y + size * 0.03, size * 0.66, reduce ? 0 : Math.sin(s.seen * 14) * 0.25 * Math.max(0, 1 - s.seen * 1.6), s.color);
    if (s.saved) {
      onScreen(kit, frame, shield, spot.x + size * 0.3, y + size * 0.26, size * 0.5);
      return;
    }
    // Dizzy stars: this one is out.
    for (let i = -1; i < 2; i++)
      onScreen(kit, frame, star, spot.x + i * size * 0.33, y - size * (0.47 - Math.abs(i) * 0.1), size * 0.3, i * 0.3 + (reduce ? 0 : Math.sin(elapsed * 6 + i) * 0.2), swatch("#ffd23e"));
  }

  return {
    /** The player's power reached this rival. */
    add({ x, z, color }: { x: number; z: number; color: string }, lightning: boolean, saved = false) {
      const s = list.reduce((a, b) => (b.age > a.age ? b : a));
      Object.assign(s, { x, z, lightning, saved, age: 0, seen: -1, time: lightning ? 1.9 : 1.3 });
      s.color.copy(swatch(color));
    },
    reset() {
      for (const s of list) s.age = 99;
    },
    /** Before the kit is sent: find the places and draw the bolts. */
    draw(frame: Frame) {
      const { dt, reduce, hero, show } = frame;
      for (const s of list) {
        if (!alive(s)) continue;
        if (show || hero.id !== 0) {
          s.age = 99;
          continue;
        }
        const fresh = s.age === 0;
        s.age += Math.min(Math.max(0, dt), 0.06);
        if (s.seen >= 0) s.seen += Math.min(Math.max(0, dt), 0.06);
        settle(s, frame);
        // Other hits in the view have their own great star.
        if (fresh && !s.lightning && s.spot.inside) s.age = 99;
        else if (s.lightning && !reduce && !s.spot.inside && s.age < BOLT) bolt(s, frame);
      }
    },
    /** With the signs: up to `free` marks. Returns how many are drawn. */
    marks(frame: Frame, free: number) {
      let n = 0;
      for (const s of list) {
        if (n >= free || !alive(s)) continue;
        if (s.seen < 0) s.seen = 0.001;
        mark(s, frame);
        n++;
      }
      return n;
    },
    /** Whether a mark stands near this pixel. */
    taken: (x: number, y: number, room: number) =>
      list.some((s) => alive(s) && !s.spot.inside && Math.abs(s.spot.x - x) < room && Math.abs(s.spot.y - y) < room),
  };
}
export type Strikes = ReturnType<typeof strikesView>;

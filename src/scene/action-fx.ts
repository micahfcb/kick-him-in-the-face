import * as T from "three";
import { ground } from "../field.ts";
import type { Player } from "../game.ts";
import type { Kit } from "./action-kit.ts";
import { swatch } from "./parts.ts";
import { behindBack, clearOfBack, right } from "./sight.ts";

type Beat = {
  kind: "wave" | "icon" | "spike" | "glow" | "column" | "fleck" | "comet" | "bolt" | "ray";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Downward pull and air drag of a fleck. */
  fall: number;
  drag: number;
  /** Size at the start and at the end. */
  size: number;
  to: number;
  width: number;
  spin: number;
  turn: number;
  picture: number;
  opacity: number;
  push: number;
  /** Minimum size on the first frame of a star. */
  startScale: number;
  /** Hold a star at full size for its whole lifetime. */
  steady: boolean;
  accent?: string;
  impact: number;
  /** An icon beside its place: units to the right on the screen. */
  side: number;
  age: number;
  ttl: number;
  /** Player that a comet flies to, or that an icon stays above; -1 for none. */
  home: number;
  color: T.Color;
};
type Options = Partial<Omit<Beat, "kind" | "x" | "y" | "z" | "color">> & {
  time?: number;
  delay?: number;
};

const LIMIT = 220;
const START = {
  vx: 0, vy: 0, vz: 0, fall: 0, drag: 0, size: 1, to: 1, width: 0.5, spin: 0,
  turn: 0, picture: 0, opacity: 1, push: 0, startScale: 0, steady: false, accent: undefined, impact: 0, side: 0, age: 0, ttl: 0.6, home: -1,
};

/** Out quickly, a little too far, and back. */
const spring = (t: number) => {
  const u = Math.min(1, t) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};
/** A bolt strikes at full width and gets thin. */
export const boltWidth = (t: number) =>
  t < 0.1 ? 0.4 + t * 9 : Math.max(0, 1 - (t - 0.1) / 0.9) ** 0.7;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

/** Timed pictures, waves, sparks and lights. One fixed pool, no allocation per
 * frame. An effect gives its shapes once and forgets them. */
export function timeline(kit: Kit) {
  const spare: Beat[] = Array.from({ length: LIMIT }, () => ({
    ...START,
    kind: "wave" as const,
    x: 0,
    y: 0,
    z: 0,
    color: new T.Color(),
  }));
  const active: Beat[] = [];
  let calm = false;

  function add(kind: Beat["kind"], x: number, y: number, z: number, color: string, options: Options) {
    const { time = 0.6, delay = 0, ...rest } = options;
    const b = spare.pop() ?? active.shift()!;
    Object.assign(b, START, rest, { kind, x, y, z, ttl: time, age: -delay });
    b.color.copy(swatch(color));
    active.push(b);
    return b;
  }

  function show(b: Beat, t: number, dt: number, players: readonly Player[]) {
    switch (b.kind) {
      case "wave": {
        const grow = calm ? 0.55 : easeOut(t);
        const radius = b.size + (b.to - b.size) * grow;
        kit.hoops.ring(b.x, b.z, radius, Math.min(radius, b.width * (1 - t * 0.75)), b.color, b.opacity * (1 - t * t));
        break;
      }
      case "icon": {
        const p = players[b.home];
        const x = (p ? p.x : b.x) + right.x * b.side,
          z = (p ? p.z : b.z) + right.z * b.side,
          y = (p ? ground(p.x, p.z) + b.y : b.y) + (calm ? 0 : easeOut(t) * b.vy);
        const pop = calm ? 1 : spring(t * 5) * Math.min(1, (1 - t) * 5);
        const tilt = calm ? 0 : Math.sin(t * 9) * 0.14 * (1 - t);
        // Signs lie over all light, so the picture keeps its colors.
        kit.signs.face(b.picture, x, y, z, b.size * pop, b.color, Math.min(1, (1 - t) * 6), tilt, b.push);
        break;
      }
      case "spike": {
        const pop = b.steady ? 1 : calm
          ? Math.min(1, (1 - t) * 3)
          : b.ttl < 0.1
            ? 1
          : t < 0.16
            ? T.MathUtils.lerp(b.startScale, 1, spring(t / 0.16))
            : t < 0.5
              ? 1 + (t - 0.16) * 0.25
              : Math.max(0, 1.08 * (1 - ((t - 0.5) / 0.5) ** 2));
        kit.spike(b.x, b.y, b.z, b.size * pop, b.color, b.turn + (calm ? 0 : t * b.spin),
          b.push - behindBack(b.x, b.y, b.z, b.size), b.accent ? swatch(b.accent) : undefined, !calm && b.age < b.impact);
        break;
      }
      case "ray": {
        // A line that shoots away from the hit and gets thin.
        const from = b.size + (b.to - b.size) * easeOut(t),
          length = (b.to - b.size) * 0.62 * (1 - t * 0.8),
          at = from + length / 2;
        if (clearOfBack(b.x + b.vx * at, b.y + b.vy * at, b.z + b.vz * at, length) < 0.5) break;
        kit.cards.along(b.picture, b.x + b.vx * at, b.y + b.vy * at, b.z + b.vz * at, b.vx * length, b.vy * length, b.vz * length, b.width * (1 - t * t), b.color, b.opacity);
        break;
      }
      case "glow":
        kit.lights.glow(b.x, b.y, b.z, b.size + (b.to - b.size) * easeOut(t), b.color, b.opacity * (1 - t) * (1 - t), b.push - behindBack(b.x, b.y, b.z, b.size));
        break;
      case "column":
        kit.lights.column(b.x, b.y, b.z, b.width * (1 - t * 0.6), b.size, b.color, b.opacity * (1 - t));
        break;
      case "bolt": {
        kit.bolt(b.x, b.y, b.z, b.size, b.width * (calm ? 1 - t : boltWidth(t)));
        break;
      }
      case "fleck": {
        const slow = Math.exp(-b.drag * dt);
        b.vx *= slow;
        b.vz *= slow;
        b.vy = b.vy * slow - b.fall * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        const floor = ground(b.x, b.z) + 0.08;
        if (b.y < floor && b.vy < 0) {
          b.y = floor;
          b.vy *= -0.35;
          b.vx *= 0.6;
          b.vz *= 0.6;
        }
        b.turn += b.spin * dt;
        const size = (b.size + (b.to - b.size) * t) * Math.min(1, (1 - t) * 3.5) * clearOfBack(b.x, b.y, b.z, b.size);
        if (size < 0.01) break;
        // Paper and blades turn over in the air, so their width breathes.
        const flip = b.width < 0 ? Math.abs(Math.cos(b.turn * 1.7)) * 0.85 + 0.15 : 1;
        kit.cards.face(b.picture, b.x, b.y, b.z, size * flip, b.color, b.opacity, b.turn, b.push, size);
        break;
      }
      case "comet": {
        const p = players[b.home];
        if (!p) break;
        const k = t * t * (1.6 - 0.6 * t),
          bow = Math.sin(t * Math.PI);
        const px = b.x,
          py = b.y,
          pz = b.z;
        const x = b.vx + (p.x - b.vx) * k + b.drag * bow,
          y = b.vy + (ground(p.x, p.z) + 1.3 - b.vy) * k + b.fall * bow,
          z = b.vz + (p.z - b.vz) * k + b.width * bow;
        b.x = x;
        b.y = y;
        b.z = z;
        const free = clearOfBack(x, y, z, b.size);
        if (free < 0.05) break;
        if (dt > 0 && t > 0.02)
          kit.cards.along(b.push, (x + px) / 2, (y + py) / 2, (z + pz) / 2, (x - px) * 3.2, (y - py) * 3.2, (z - pz) * 3.2, b.size * 0.8 * free, b.color, 0.7);
        kit.cards.face(b.picture, x, y, z, b.size * (1 - t * 0.35) * free, b.color, 1, t * 9, 0.4);
        break;
      }
    }
  }

  return {
    /** A ring that runs over the grass. */
    wave: (x: number, z: number, color: string, from: number, to: number, options: Options = {}) =>
      void add("wave", x, 0, z, color, { size: from, to, ...options }),
    /** A picture that pops up. With `home` it stays above that player at height y. */
    icon: (picture: number, x: number, y: number, z: number, size: number, options: Options = {}) =>
      void add("icon", x, y, z, "#ffffff", { picture, size, vy: 0.9, time: 0.9, ...options }),
    /** One comic star. */
    spike: (x: number, y: number, z: number, size: number, color: string, options: Options = {}) =>
      void add("spike", x, y, z, color, { size, spin: 0.5, ...options }),
    /** A short flash of light. There is none with reduced motion. */
    glow: (x: number, y: number, z: number, size: number, color: string, options: Options = {}) =>
      void (calm || add("glow", x, y, z, color, { size: size * 0.6, to: size, time: 0.35, ...options })),
    column: (x: number, z: number, height: number, width: number, color: string, options: Options = {}) =>
      void add("column", x, ground(x, z), z, color, { size: height, width, ...options }),
    bolt: (x: number, z: number, options: Options = {}) =>
      void add("bolt", x, ground(x, z) - 0.2, z, "#ffffff", { size: 34, width: 4.6, time: 0.5, ...options }),
    /** Lines that shoot out to all sides. */
    rays(picture: number, x: number, y: number, z: number, color: string, n: number, from: number, to: number, width: number, options: Options = {}) {
      if (calm) return;
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random() * 0.5) / n) * Math.PI * 2,
          up = 0.1 + 0.75 * Math.abs(Math.sin(i * 2.4)),
          flat = Math.sqrt(1 - up * up),
          reach = 0.75 + Math.random() * 0.4;
        add("ray", x, y, z, color, {
          picture, size: from, to: to * reach, width, time: 0.3, ...options,
          vx: Math.cos(a) * flat, vy: up, vz: Math.sin(a) * flat,
        });
      }
    },
    /** Small pictures thrown up from one point. */
    flecks(
      picture: number,
      x: number,
      y: number,
      z: number,
      color: string,
      n: number,
      { speed = 5, up = 5, size = 0.4, from = 0, sides = false, ...options }: Options & {
        speed?: number;
        up?: number;
        /** Start on a circle this wide, to keep the player in view. */
        from?: number;
        /** Leave either side of a figure in the plane of the screen. */
        sides?: boolean;
      } = {},
    ) {
      if (calm) n = Math.min(n, 2);
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random() * 0.8) / n) * Math.PI * 2,
          v = speed * (0.55 + Math.random() * 0.6);
        const across = (i % 2 === 0 ? 1 : -1) * (0.9 + 0.24 * Math.sin(a));
        const dx = sides ? right.x * across : Math.cos(a),
          dz = sides ? right.z * across : Math.sin(a);
        add("fleck", x + dx * from, y, z + dz * from, color, {
          picture,
          fall: 13,
          drag: 1.2,
          to: size,
          time: 0.75,
          ...options,
          size: size * (0.75 + Math.random() * 0.5),
          vx: dx * v,
          vz: dz * v,
          vy: up * (0.6 + Math.random() * 0.7),
          turn: a,
          spin: (Math.random() - 0.5) * 12,
        });
      }
    },
    /** Pictures that fly apart in a ball: the bloom of a firework. */
    shell(picture: number, x: number, y: number, z: number, color: string, n: number, speed: number, size: number, options: Options = {}) {
      if (calm) return;
      for (let i = 0; i < n; i++) {
        const up = 1 - (2 * (i + 0.5)) / n,
          flat = Math.sqrt(1 - up * up),
          a = i * 2.39996;
        add("fleck", x, y, z, color, {
          picture, size, to: size * 0.5, time: 1.3, fall: 3.2, drag: 1.7, ...options,
          vx: Math.cos(a) * flat * speed, vy: up * speed + 1.5, vz: Math.sin(a) * flat * speed, turn: a,
        });
      }
    },
    /** Glints that fly from a point into a player. */
    comets(x: number, y: number, z: number, player: number, color: string, n: number, picture: number, trail: number, size = 0.5, delay = 0) {
      if (calm) return;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.6;
        add("comet", x, y, z, color, {
          picture,
          push: trail,
          home: player,
          size,
          time: 0.42 + i * 0.05,
          delay,
          vx: x,
          vy: y,
          vz: z,
          drag: Math.cos(a) * 1.5,
          width: Math.sin(a) * 1.5,
          fall: 1.2 + (i % 3) * 0.7,
        });
      }
    },
    reset() {
      spare.push(...active.splice(0));
    },
    get size() {
      return active.length;
    },
    draw(dt: number, reduce: boolean, players: readonly Player[]) {
      calm = reduce;
      const step = Math.min(Math.max(0, dt), 0.06);
      let kept = 0;
      for (let i = 0; i < active.length; i++) {
        const b = active[i]!;
        b.age += step;
        if (b.age >= b.ttl) {
          spare.push(b);
          continue;
        }
        active[kept++] = b;
        if (b.age >= 0) show(b, b.age / b.ttl, step, players);
      }
      active.length = kept;
    },
  };
}

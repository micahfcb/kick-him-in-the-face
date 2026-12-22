import * as T from "three";
import { sculpt, soft, turned } from "./scene/action-model.ts";

export type Variant = "sport" | "truck" | "van";

/** Body colors, given out in the order the vehicles arrive. Red, gold and cyan
 * stay free, because they mean danger, reward and safety. */
export const VEHICLE_PAINT = ["#2f86ea", "#9a62e8", "#ec5fa8", "#f4efe2"];
/** Radius of the wheels, which also sets how fast they roll. */
export const WHEEL_RADIUS: Record<Variant, number> = { sport: 0.52, van: 0.5, truck: 0.68 };

const TYRE = "#1d2733",
  TRIM = "#26323f",
  GLASS = "#1f4668",
  CREAM = "#fff4dc",
  CHROME = "#cfdae4";

type Model = ReturnType<typeof sculpt>;

/** A fat toy tyre with a cream hub and a star of bolts. */
function wheels(m: Model, radius: number, width: number, track: number, axles: number[], hub: string) {
  const w = width / 2;
  for (const side of [-1, 1])
    for (const z of axles) {
      const axle = [radius, z] as const,
        turn = [0, 0, -side * (Math.PI / 2)] as const;
      const part = { at: [side * track, radius, z], turn, kind: "wheel", axle } as const;
      m.add(
        turned([
          [radius * 0.5, -w],
          [radius * 0.86, -w],
          [radius, -w * 0.55],
          [radius, w * 0.55],
          [radius * 0.86, w],
          [radius * 0.56, w * 0.92],
        ]),
        TYRE,
        { ...part, gloss: 0.15 },
      );
      m.add(
        turned([
          [radius * 0.62, w * 0.86],
          [radius * 0.56, w * 1.02],
          [radius * 0.22, w * 0.9],
          [radius * 0.2, w * 1.2],
          [0, w * 1.25],
        ]),
        hub,
        { ...part, gloss: 0.6 },
      );
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        m.add(new T.SphereGeometry(radius * 0.09, 5, 4), TRIM, {
          at: [side * (track + w * 0.98), radius + Math.cos(a) * radius * 0.38, z + Math.sin(a) * radius * 0.38],
          scale: [0.7, 1, 1],
          kind: "wheel",
          axle,
        });
      }
    }
}

/** Two round headlights with pupils and heavy brows: the face of a vehicle.
 * It looks friendly while it waits, and angry when it hunts. */
function face(m: Model, x: number, y: number, z: number, r: number) {
  for (const side of [-1, 1]) {
    m.add(new T.SphereGeometry(r * 1.16, 12, 8), TRIM, { at: [side * x, y, z + r * 0.26], scale: [1, 1, 0.55] });
    m.add(new T.SphereGeometry(r, 14, 10), "#fffbe8", {
      at: [side * x, y, z],
      scale: [1, 1, 0.6],
      kind: "eye",
      gloss: 0.9,
    });
    m.add(new T.SphereGeometry(r * 0.46, 10, 7), "#12203a", {
      at: [side * x * 0.93, y - r * 0.05, z - r * 0.47],
      scale: [1, 1.15, 0.4],
      gloss: 1,
    });
    m.add(soft(r * 2.35, r * 0.62, r * 0.9, r * 0.26), "#ffffff", {
      at: [side * x, y + r * 1.02, z - r * 0.16],
      kind: "brow",
      paint: true,
      axle: [side, r],
      gloss: 0.55,
    });
  }
}

/** The trap cannon with the state lamp on the roof. */
function cannon(m: Model, y: number, z: number) {
  m.add(soft(0.62, 0.18, 0.66, 0.08), TRIM, { at: [0, y + 0.05, z] });
  m.add(
    turned([
      [0, -0.34],
      [0.2, -0.32],
      [0.2, 0.2],
      [0.27, 0.24],
      [0.27, 0.36],
      [0.17, 0.36],
      [0.15, 0.1],
    ], 12),
    CHROME,
    { at: [0, y + 0.3, z - 0.12], turn: [-0.95, 0, 0], gloss: 0.8 },
  );
  m.add(new T.SphereGeometry(0.2, 12, 8), "#ffffff", { at: [0, y + 0.34, z + 0.32], kind: "beacon", gloss: 0.8 });
}

const PAINTED = { paint: true, gloss: 0.72 } as const;

function racer(m: Model) {
  // A beetle back, a round nose and four fat wings over the wheels.
  const shell = (p: T.Vector3) => {
    const nose = Math.max(0, -p.z - 0.35) / 1.5,
      back = Math.max(0, p.z - 0.6) / 1.3;
    p.x *= 1 - 0.2 * nose * nose - 0.14 * back * back;
    if (p.y > 0) p.y *= 1 - 0.3 * nose * nose - 0.1 * back;
    p.y += p.y < 0 ? 0.1 * nose * nose : 0;
  };
  m.add(soft(1.72, 0.78, 3.8, 0.34, 3), "#ffffff", { at: [0, 0.8, 0], bend: shell, ...PAINTED });
  m.add(soft(0.42, 0.8, 3.86, 0.3, 3), CREAM, { at: [0, 0.815, 0], bend: shell, gloss: 0.6 });
  for (const side of [-1, 1])
    for (const z of [-1.2, 1.22])
      m.add(new T.SphereGeometry(0.6, 12, 8), "#ffffff", {
        at: [side * 0.8, 0.66, z],
        scale: [0.56, 0.9, 1.22],
        ...PAINTED,
      });
  m.add(soft(1.42, 0.86, 1.95, 0.4, 2), GLASS, {
    at: [0, 1.32, 0.2],
    bend: (p) => {
      if (p.y > 0) {
        p.x *= 0.82;
        p.z = p.z * 0.72 + 0.06;
      }
    },
    gloss: 1,
  });
  m.add(soft(1.16, 0.18, 1.3, 0.08, 1), "#ffffff", { at: [0, 1.76, 0.26], ...PAINTED });
  // Tail wing.
  for (const x of [-0.55, 0.55]) m.add(soft(0.1, 0.42, 0.24, 0.04), TRIM, { at: [x, 1.24, 1.68] });
  m.add(soft(1.75, 0.13, 0.52, 0.06), CREAM, { at: [0, 1.48, 1.74], turn: [0.16, 0, 0], gloss: 0.6 });
  m.add(soft(1.34, 0.24, 0.26, 0.11), CHROME, { at: [0, 0.5, -1.86], gloss: 0.9 });
  m.add(soft(1.4, 0.24, 0.24, 0.11), CHROME, { at: [0, 0.52, 1.88], gloss: 0.9 });
  face(m, 0.52, 0.93, -1.62, 0.3);
  cannon(m, 1.83, 0.3);
  wheels(m, WHEEL_RADIUS.sport, 0.44, 0.92, [-1.2, 1.22], CREAM);
}

function van(m: Model) {
  // A loaf of bread on wheels: paint below, cream above.
  const loaf = (p: T.Vector3) => {
    if (p.z < -1.2 && p.y > 0) p.z += p.y * 0.34;
  };
  m.add(soft(1.9, 1.75, 3.9, 0.42, 3), CREAM, { at: [0, 1.38, 0], bend: loaf, gloss: 0.55 });
  m.add(soft(1.98, 0.86, 3.98, 0.36, 3), "#ffffff", { at: [0, 0.86, 0], ...PAINTED });
  m.add(soft(1.62, 0.66, 0.4, 0.18, 2), GLASS, { at: [0, 1.7, -1.62], turn: [0.32, 0, 0], gloss: 1 });
  m.add(soft(1.97, 0.5, 0.86, 0.16, 1), GLASS, { at: [0, 1.72, -0.72], gloss: 1 });
  m.add(soft(1.97, 0.5, 1.5, 0.16, 1), GLASS, { at: [0, 1.72, 0.72], gloss: 1 });
  m.add(soft(1.5, 0.12, 2.5, 0.05), TRIM, { at: [0, 2.28, 0.3] });
  for (const x of [-0.62, 0.62]) m.add(soft(0.1, 0.1, 2.6, 0.04), CHROME, { at: [x, 2.38, 0.3], gloss: 0.9 });
  m.add(soft(1.7, 0.26, 0.28, 0.12), CHROME, { at: [0, 0.52, -1.98], gloss: 0.9 });
  m.add(soft(1.7, 0.26, 0.28, 0.12), CHROME, { at: [0, 0.52, 1.98], gloss: 0.9 });
  face(m, 0.6, 1.02, -1.98, 0.31);
  cannon(m, 2.34, 0.45);
  wheels(m, WHEEL_RADIUS.van, 0.42, 0.94, [-1.22, 1.24], "#ffffff");
}

function truck(m: Model) {
  // A monster truck: small body, huge wheels.
  m.add(soft(1.24, 0.34, 3.5, 0.12), TRIM, { at: [0, 0.92, 0] });
  m.add(soft(1.7, 0.72, 1.7, 0.3, 2), "#ffffff", {
    at: [0, 1.42, -1.1],
    bend: (p) => {
      if (p.z < 0 && p.y > 0) p.y *= 0.76;
    },
    ...PAINTED,
  });
  m.add(soft(1.72, 0.98, 1.2, 0.3, 2), "#ffffff", { at: [0, 1.68, -0.2], ...PAINTED });
  m.add(soft(1.5, 0.66, 0.94, 0.24, 2), GLASS, {
    at: [0, 2.06, -0.36],
    bend: (p) => {
      if (p.y > 0) p.z = p.z * 0.76 + 0.1;
    },
    gloss: 1,
  });
  m.add(soft(1.5, 0.16, 0.84, 0.07), "#ffffff", { at: [0, 2.44, -0.2], ...PAINTED });
  // Open box behind the cab.
  m.add(soft(1.5, 0.14, 1.62, 0.06), TRIM, { at: [0, 1.3, 1.2] });
  for (const x of [-0.84, 0.84]) m.add(soft(0.2, 0.58, 1.72, 0.09), "#ffffff", { at: [x, 1.5, 1.2], ...PAINTED });
  m.add(soft(1.86, 0.58, 0.2, 0.09), CREAM, { at: [0, 1.5, 2.02], gloss: 0.6 });
  for (const x of [-0.66, 0.66])
    m.add(turned([[0.1, -0.5], [0.1, 0.4], [0.14, 0.44], [0.14, 0.56], [0.07, 0.56]], 10), CHROME, { at: [x, 2.1, 0.5], gloss: 0.9 });
  m.add(soft(1.72, 0.32, 0.3, 0.13), CHROME, { at: [0, 1.0, -1.94], gloss: 0.9 });
  face(m, 0.52, 1.5, -1.86, 0.3);
  cannon(m, 1.34, 1.12);
  wheels(m, WHEEL_RADIUS.truck, 0.62, 0.98, [-1.18, 1.24], CREAM);
}

/** One whole vehicle in one geometry. It drives toward -z. */
export function makeVehicle(variant: Variant = "sport") {
  const m = sculpt();
  if (variant === "van") van(m);
  else if (variant === "truck") truck(m);
  else racer(m);
  return m.build();
}

/** A chubby aeroplane with two propellers and a ray lamp in its belly. */
export function makeAircraft() {
  const m = sculpt();
  const WHITE = "#f7f1e4",
    RED = "#e2453a",
    NAVY = "#2b3f68";
  const lie = [-Math.PI / 2, 0, 0] as const;
  // Along the y axis first, nose up, then laid down to point at -z.
  m.add(
    turned([[0.02, -4.7], [0.24, -4.55], [0.42, -3.6], [0.86, -1.6], [1.12, 0.4], [1.12, 2.2], [0.96, 3.1], [0.7, 3.62]], 18),
    WHITE,
    { turn: lie, gloss: 0.7 },
  );
  m.add(turned([[0.7, 3.6], [0.52, 3.95], [0.24, 4.18], [0, 4.24]], 18), RED, { turn: lie, gloss: 0.8 });
  m.add(turned([[1.14, 0.1], [1.15, 0.5]], 18), RED, { turn: lie, gloss: 0.7 });
  const swept = (reach: number, sweep: number, taper: number) => (p: T.Vector3) => {
    const t = Math.abs(p.x) / reach;
    p.z = p.z * (1 - taper * t) + sweep * t;
    p.y = p.y * (1 - 0.5 * t) + 0.35 * t * t;
  };
  m.add(soft(11.4, 0.34, 2.3, 0.16, 3), WHITE, { at: [0, -0.3, -0.5], bend: swept(5.7, 0.9, 0.45), gloss: 0.6 });
  for (const side of [-1, 1]) {
    m.add(soft(1.5, 0.3, 1.46, 0.14, 2), RED, { at: [side * 5.05, -0.02, 0.34], turn: [0, 0, side * 0.12], gloss: 0.7 });
    m.add(turned([[0.18, -1.3], [0.4, -0.7], [0.48, 0.3], [0.44, 0.9], [0.2, 1.06]], 14), NAVY, {
      at: [side * 2.5, -0.28, -0.9],
      turn: lie,
      gloss: 0.7,
    });
    const axle = [side * 2.5, -0.28] as const;
    m.add(new T.SphereGeometry(0.2, 10, 7), RED, { at: [side * 2.5, -0.28, -1.98], kind: "propeller", axle });
    for (const a of [0, Math.PI / 2])
      m.add(soft(2.1, 0.2, 0.07, 0.03), "#ffe08a", {
        at: [side * 2.5, -0.28, -2.04],
        turn: [0, 0, a],
        kind: "propeller",
        axle,
      });
  }
  m.add(soft(4.2, 0.24, 1.2, 0.11, 2), WHITE, { at: [0, 0.35, 3.9], bend: swept(2.1, 0.4, 0.4), gloss: 0.6 });
  m.add(soft(0.26, 1.7, 1.5, 0.12, 2), RED, {
    at: [0, 1.15, 3.75],
    bend: (p) => {
      p.z = p.z * (p.y > 0 ? 0.66 : 1) + (p.y + 0.85) * 0.35;
    },
    gloss: 0.7,
  });
  // Windscreen, round windows and the same kind of face as the vehicles.
  m.add(soft(1.3, 0.6, 1.1, 0.26, 2), "#23405f", { at: [0, 0.86, -2.2], turn: [0.28, 0, 0], gloss: 1 });
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++)
      m.add(new T.SphereGeometry(0.2, 8, 6), "#23405f", { at: [side * 1.03, 0.34, -1 + i * 0.8], scale: [0.4, 1, 1], gloss: 1 });
  face(m, 0.42, 0.22, -3.36, 0.3);
  // The ray lamp.
  m.add(turned([[0.5, 0], [0.62, -0.3], [0.44, -0.42]], 14), NAVY, { at: [0, -0.92, -0.2] });
  m.add(new T.SphereGeometry(0.4, 14, 9), "#ffffff", { at: [0, -1.24, -0.2], kind: "beacon", gloss: 1 });
  return m.build();
}

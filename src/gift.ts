import * as T from "three";
import { sculpt, soft } from "./scene/action-model.ts";

export const PAPER = "#f2a01e",
  RIBBON = "#fff5da";

/** A wrapped present in matte gold paper with a fat pale bow: one geometry.
 * The plain version is for the distance, where the bow is a few pixels. */
export function makeGift(plain = false) {
  const m = sculpt();
  const box = (w: number, h: number, d: number, r: number) =>
    plain ? new T.BoxGeometry(w, h, d) : soft(w, h, d, r);
  const paper = { gloss: 0.12, paint: true, hard: plain } as const,
    ribbon = { gloss: 0.42, hard: plain } as const;
  m.add(box(0.94, 0.76, 0.9, 0.09), PAPER, { at: [0, 0.4, 0], ...paper });
  m.add(box(1.06, 0.22, 1.02, 0.07), "#ffb636", { at: [0, 0.82, 0], ...paper });
  m.add(box(0.24, 0.8, 0.97, 0.05), RIBBON, { at: [0, 0.4, 0], ...ribbon });
  m.add(box(0.27, 0.25, 1.08, 0.05), RIBBON, { at: [0, 0.82, 0], ...ribbon });
  m.add(box(1.01, 0.8, 0.24, 0.05), RIBBON, { at: [0, 0.4, 0], ...ribbon });
  m.add(box(1.12, 0.25, 0.27, 0.05), RIBBON, { at: [0, 0.82, 0], ...ribbon });
  for (const side of [-1, 1]) {
    if (plain) {
      m.add(new T.OctahedronGeometry(0.28), RIBBON, { at: [side * 0.24, 1.12, 0], ...ribbon });
      continue;
    }
    // Two loops and two loose ends.
    m.add(new T.TorusGeometry(0.2, 0.09, 6, 10), RIBBON, {
      at: [side * 0.25, 1.13, 0],
      turn: [0, side * 0.35, side * 0.55],
      scale: [1.2, 0.9, 1.25],
      ...ribbon,
    });
    m.add(soft(0.17, 0.05, 0.46, 0.02), RIBBON, {
      at: [side * 0.26, 0.98, 0.24],
      turn: [0.28, side * 0.75, 0],
      ...ribbon,
    });
  }
  if (!plain) m.add(new T.SphereGeometry(0.13, 8, 6), RIBBON, { at: [0, 1.04, 0], ...ribbon });
  return m.build();
}

/** The striped parachute of a sky crate, with its lines. The crate hangs at 0. */
export function makeParachute() {
  const m = sculpt();
  const COLORS = ["#ffc52e", "#fffaf0", "#f35c83", "#fffaf0"],
    GORES = 12,
    WIDTH = 4.6,
    RISE = 5.4;
  for (let i = 0; i < GORES; i++) {
    const a = (i / GORES) * Math.PI * 2,
      arc = (Math.PI * 2) / GORES;
    // Each stripe swells between the lines and ends in a round hem.
    const gore = new T.SphereGeometry(1, 4, 6, a, arc, 0, Math.PI * 0.52);
    m.add(gore, COLORS[i % 4]!, {
      at: [0, RISE, 0],
      scale: [WIDTH, 3.1, WIDTH],
      gloss: 0.25,
      bend: (p) => {
        const across = (Math.atan2(p.z, -p.x) + Math.PI * 4) % arc,
          swell = Math.sin((across / arc) * Math.PI),
          low = 1 - Math.max(0, p.y);
        p.multiplyScalar(1 + swell * 0.07 * low);
        p.y += swell * 0.1 * low * low;
      },
    });
    if (i % 2) continue;
    const foot = new T.Vector3(0, 1.4, 0),
      hem = new T.Vector3(-Math.cos(a) * WIDTH, RISE, Math.sin(a) * WIDTH),
      along = hem.clone().sub(foot);
    const turn = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), along.clone().normalize()),
    );
    m.add(new T.CylinderGeometry(0.035, 0.035, along.length(), 3, 1, true), "#fff5da", {
      at: foot.add(hem).multiplyScalar(0.5).toArray(),
      turn: [turn.x, turn.y, turn.z],
      hard: true,
    });
  }
  return m.build();
}

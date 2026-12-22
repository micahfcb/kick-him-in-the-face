import * as T from "three";
import { arenaRadius, ground } from "../field.ts";
import type { Point, Sculptor } from "./venue-kit.ts";

/** Everything here stands on or behind this circle: the follow camera can
 * swing out almost 20 units behind a player at the boundary. */
export const FRONT = arenaRadius + 24.2;
const FIRST_ROW = FRONT + 3.6,
  STEPS = 128;
const { smoothstep: ramp, lerp } = T.MathUtils;

/** The bowl at one angle. 0 is north, where the landmark stands. */
export function bowlAt(angle: number, city: number) {
  // Turn from the north, 0 to 1 at the south end.
  const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / Math.PI;
  const style = city % 3;
  // Low toward the landmark, high along the sides, lower again in the south.
  let high = ramp(turn, 0.09, 0.3);
  if (style === 1) high *= 1 - 0.75 * ramp(turn, 0.7, 0.92);
  if (style === 2) high *= 0.55 + 0.45 * Math.abs(Math.sin(turn * Math.PI * 2)) ** 0.7;
  const upper = ramp(high, 0.34, 0.7),
    lower = lerp(8.4, 15, high),
    y0 = 1.7,
    r1 = FIRST_ROW + lower,
    y1 = y0 + lower * 0.56,
    y2 = y1 + 3.4 * upper,
    r2 = r1 + 0.6 + 14 * upper,
    y3 = y2 + 10 * upper;
  const roof = ramp(high, 0.6, 0.9);
  return { high, upper, r0: FIRST_ROW, y0, r1, y1, y2, r2, y3, roof };
}
type Bowl = ReturnType<typeof bowlAt>;
const on = (angle: number, r: number, y: number): Point => [Math.sin(angle) * r, y, -Math.cos(angle) * r];
export const TUNNEL = 0.035;
/** The floodlight masts frame the landmark and the far end. */
const MASTS = [0.62, -0.62, 2.5, -2.5];

/** Stands, roof, boards, tunnel and masts around the pitch. */
export function buildStadium(s: Sculptor, city: number, colors: { main: string; second: string; shell: string }) {
  const { main, second, shell } = colors;
  const tint = `#${new T.Color(main).lerp(new T.Color("#ffffff"), 0.45).getHexString()}`;
  const ring = (
    r: (b: Bowl, a: number) => number, y: (b: Bowl, a: number) => number,
    r2: (b: Bowl, a: number) => number, y2: (b: Bowl, a: number) => number,
    color: string | ((i: number) => string),
    options: Parameters<Sculptor["quad"]>[2] & { cells?: number; rows?: (b: Bowl) => number } = {},
    skip: (b: Bowl, a: number) => boolean = () => false,
  ) => {
    for (let i = 0; i < STEPS; i++) {
      const a = (i / STEPS) * Math.PI * 2, b = ((i + 1) / STEPS) * Math.PI * 2;
      const p = bowlAt(a, city), q = bowlAt(b, city);
      if (skip(p, a) && skip(q, b)) continue;
      const cells = options.cells ?? 1, u = i * cells, v = (i + 1) * cells;
      const top = options.rows ? [options.rows(p), options.rows(q)] : [1, 1];
      // Pieces belong to the slice of their own middle.
      const [mx, , mz] = on((a + b) / 2, r(p, a), 0);
      s.at(mx, 0, mz, 0, 1, () => {
        const shift = ([x, h, z]: Point): Point => [x - mx, h, z - mz];
        s.quad([on(a, r(p, a), y(p, a)), on(b, r(q, b), y(q, b)), on(b, r2(q, b), y2(q, b)), on(a, r2(p, a), y2(p, a))].map(shift),
          typeof color === "string" ? color : color(i),
          { ...options, uv: [[u, 0], [v, 0], [v, top[1]!], [u, top[0]!]] });
      });
    }
  };
  const field = (r: number) => (_: Bowl, a: number) => ground(Math.sin(a) * r, -Math.cos(a) * r);
  const at = (r: number) => () => r;
  // Running apron between the turf and the first row.
  ring(at(FRONT - 0.5), (b, a) => field(FRONT)(b, a) + 0.04, at(FIRST_ROW + 0.3), () => 0.1, "#7f8fa3");
  // Perimeter boards.
  ring(at(FRONT), (b, a) => field(FRONT)(b, a) - 0.5, at(FRONT + 0.08), (b, a) => field(FRONT)(b, a) + 1.25,
    (i) => [main, second, "#1f3f77"][Math.floor(i / 2) % 3]!, { look: "boards", cells: 0.75, seed: city });
  const tunnel = (_: Bowl, a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < TUNNEL;
  // Front wall, lower tier, concourse with banners, upper tier, rim.
  ring(at(FIRST_ROW), () => -2.5, at(FIRST_ROW), (b) => b.y0 + 0.8,
    (i) => [main, second, "#1f3f77", "#e2574c", "#2f9e8f"][i % 5]!, { look: "panels", seed: city });
  ring(at(FIRST_ROW), (b) => b.y0, (b) => b.r1, (b) => b.y1, (i) => (Math.floor(i / 4) % 2 ? main : second),
    { look: "seats", cells: 4, rows: (b) => (b.r1 - b.r0) / 1.28 }, tunnel);
  ring((b) => b.r1, (b) => b.y1, (b) => b.r1 + 0.1, (b) => Math.max(b.y1 + 0.9, b.y2 - 0.9), shell);
  ring((b) => b.r1 - 0.35 * b.upper, (b) => b.y2 - 1.1 * b.upper, (b) => b.r1 - 0.35 * b.upper, (b) => b.y2 + 0.75 * b.upper,
    (i) => [main, "#f6efe0", second, "#f6efe0"][Math.floor(i / 2) % 4]!, { look: "boards", cells: 0.75, seed: 5 }, (b) => b.upper < 0.05);
  ring((b) => b.r1 + 0.6, (b) => b.y2, (b) => b.r2, (b) => b.y3, (i) => (Math.floor(i / 4) % 2 ? second : main),
    { look: "seats", cells: 4, rows: (b) => (b.r2 - b.r1 - 0.6) / 1.28 }, (b) => b.upper < 0.05);
  ring((b) => b.r2, (b) => b.y3, (b) => b.r2 + 0.3, (b) => b.y3 + 1.1, shell);
  // The roof sweeps out over the high stands and tapers to a point.
  const back = (b: Bowl) => b.r2 + 2.2, rise = (b: Bowl) => b.y3 + 4.2 * b.roof + 1;
  const reach = (t: number) => (b: Bowl) => back(b) - 17 * b.roof * t;
  const arc = (t: number) => (b: Bowl) => rise(b) + 4.6 * b.roof * Math.sin(t * 1.9);
  const none = (b: Bowl) => b.roof < 0.02;
  for (let k = 0; k < 4; k++)
    ring(reach(k / 4), arc(k / 4), reach((k + 1) / 4), arc((k + 1) / 4),
      // Colored panels run through the white roof.
      (i) => (i % 8 < 2 ? tint : (i + k) % 2 ? "#f6f1e4" : "#d9e2ec"),
      { look: "bands", cells: 1 }, none);
  ring(reach(1), (b) => arc(1)(b) - 0.5 * b.roof, reach(1.02), (b) => arc(1)(b) + 0.9 * b.roof, shell, {}, none);
  // A line of lamps under the front edge of the roof.
  ring((b) => reach(1)(b) - 0.05, (b) => arc(1)(b) - 1.2 * b.roof, (b) => reach(1)(b) - 0.05, (b) => arc(1)(b) - 0.45 * b.roof,
    "#8094a8", { look: "lamps", cells: 7 }, none);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, b = bowlAt(a, city);
    if (b.roof < 0.05) continue;
    const [x, , z] = on(a, back(b), 0);
    s.at(x, 0, z, -a, 1, () => {
      s.tube([[0, b.y3 - 1, -0.5], [0, rise(b), 0]], 0.3, "#dfe6ee");
      // A truss below the roof, thin at the front.
      s.tube([[0, rise(b) - 1.6, 0], [0, arc(0.55)(b) - 1.1, 9.3 * b.roof], [0, arc(1)(b) - 0.5, 16.8 * b.roof]], 0.24, "#9fb0c4");
      s.tube([[0, rise(b), 0], [0, arc(0.3)(b) - 1.4, 5 * b.roof], [0, arc(0.55)(b), 9.3 * b.roof], [0, arc(0.8)(b) - 0.9, 13.6 * b.roof], [0, arc(1)(b), 16.8 * b.roof]], 0.16, "#9fb0c4", 3);
    });
  }
  // Stairs cut the tiers into blocks.
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * Math.PI * 2, b = bowlAt(a, city);
    const w = 0.55;
    const [x, , z] = on(a, b.r0, 0);
    s.at(x, 0, z, -a, 1, () => {
      const steps = (r0: number, y0: number, r1: number, y1: number) =>
        s.quad([[-w, y0 + 0.12, -(r0 - b.r0)], [w, y0 + 0.12, -(r0 - b.r0)], [w, y1 + 0.12, -(r1 - b.r0)], [-w, y1 + 0.12, -(r1 - b.r0)]],
          "#e9e5d8", { look: "bands", uv: [[0, 0], [1, 0], [1, 12], [0, 12]] });
      steps(b.r0, b.y0, b.r1, b.y1);
      if (b.upper > 0.3) steps(b.r1 + 0.6, b.y2, b.r2, b.y3);
    });
  }
  // The players' tunnel under the north stand.
  s.at(0, 0, -FIRST_ROW, 0, 1, () => {
    const arch: [number, number][] = [[-3.4, -2], [3.4, -2], [3.4, 2.6]];
    for (let i = 1; i < 8; i++) arch.push([Math.cos((i / 8) * Math.PI) * 3.4, 2.6 + Math.sin((i / 8) * Math.PI) * 2.6]);
    arch.push([-3.4, 2.6]);
    const inner = arch.map(([x, y]) => [x * 0.78, y < 0 ? y : y * 0.83] as [number, number]);
    s.cut(arch, -4, 0.5, main);
    s.cut(inner, 0.45, 0.56, "#1b2740");
    s.cut(inner.map(([x, y]) => [x * 0.62, y < 0 ? y : y * 0.7]), 0.5, 0.6, "#ffd58a", { shine: 1 });
    for (const x of [-5, 5]) {
      s.ball(x, 2.9, 0.9, 0.95, "#f7f3e8", 0.95, 10);
      s.box(x, -0.5, 0.9, 1.1, 2.6, 1.1, second);
    }
  });
  for (const turn of MASTS) {
    const [x, , z] = on(turn, FRONT + 24, 0);
    s.at(x, 0, z, -turn, 1, () => {
      const top = 41;
      for (const k of [-1, 1]) s.tube([[k * 2.6, -1, -1], [k * 0.8, top, 0.6]], 0.42, "#dfe5ec", 5, 0.28);
      for (let h = 5; h < top - 3; h += 5) {
        const w = lerp(2.5, 0.85, h / top), n = lerp(2.5, 0.85, (h + 5) / top);
        s.tube([[-w, h, -0.8], [n, h + 5, -0.6]], 0.16, "#b9c5d2", 3);
        s.tube([[w, h, -0.8], [-n, h + 5, -0.6]], 0.16, "#b9c5d2", 3);
      }
      s.at(0, top + 2.4, 1, 0, 1, () => {
        const w = 6, h = 3.6, lean = 0.9;
        s.box(0, -h - 0.4, -0.7, w * 2 + 1.2, h * 2 + 0.8, 0.9, "#38506c", { cut: 0.6 });
        s.quad([[-w, -h, 0.1 - lean * 0], [w, -h, 0.1], [w, h, 0.1], [-w, h, 0.1]], "#8094a8",
          { look: "lamps", uv: [[0, 0], [7, 0], [7, 4], [0, 4]], normals: [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]] });
      });
    });
  }
  // A scoreboard with a big ball above the south end.
  const south = bowlAt(Math.PI, city);
  s.at(0, 0, south.r2 + 3, Math.PI, 1, () => {
    const y = Math.max(south.y3 + (south.roof > 0.1 ? 12 : 4), 16);
    for (const x of [-9, 9]) s.tube([[x, 0, 0], [x, y, 0]], 0.6, "#c9d3de", 6);
    s.box(0, y, 0, 30, 13, 2, "#22375a", { cut: 1.6 });
    s.quad([[-13.4, y + 1.4, 1.1], [13.4, y + 1.4, 1.1], [13.4, y + 11.6, 1.1], [-13.4, y + 11.6, 1.1]], main,
      { look: "boards", uv: [[0, 0], [1, 0], [1, 1], [0, 1]], seed: city, shine: 0.4 });
  });
}

/** Soft beams below the masts, for evenings and rain. */
export function beamGeometry() {
  const parts: number[] = [], edge: number[] = [], index: number[] = [], sides = 20;
  for (const turn of MASTS) {
    const top = new T.Vector3(...on(turn, FRONT + 22, 43)),
      foot = new T.Vector3(...on(turn, FRONT - 42, 8));
    const run = foot.clone().sub(top), length = run.length();
    run.normalize();
    const side = new T.Vector3(0, 1, 0).cross(run).normalize(), up = run.clone().cross(side);
    const first = parts.length / 3;
    for (const [t, r] of [[0, 4.2], [1, 17]] as const)
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        const p = top.clone().addScaledVector(run, length * t).addScaledVector(n, r);
        parts.push(p.x, p.y, p.z);
        edge.push(n.x, n.y, n.z, t);
      }
    for (let k = 0; k < sides; k++) {
      const a = first + k, b = a + sides + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(parts, 3));
  g.setAttribute("edge", new T.Float32BufferAttribute(edge, 4));
  g.setIndex(index);
  return g;
}

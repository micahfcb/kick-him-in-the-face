import type { Point, Sculptor } from "./venue-kit.ts";
import { block, round } from "./venue-kit.ts";

const cream = "#fbeccb",
  white = "#fffaf0",
  dark = "#2b4560",
  gold = "#f2c14e";

/** Points on part of an ellipse in the picture plane. */
const bow = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n: number, z = 0): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z];
  });
const flat = (points: Point[]) => points.map(([x, y]) => [x, y] as [number, number]);
const PI = Math.PI;

/** Shapes that several cities use. */
function tools(s: Sculptor) {
  const spire = (x: number, z: number, w: number, h: number, tip: number, color: string, roof: string, sides = 8) => {
    s.stack(x, z, sides === 4 ? block(w, w) : round(w / 2, sides), [[0, 1.08], [h * 0.06, 1], [h, 0.94], [h, 1.2], [h + w * 0.18, 1.2]],
      color, { look: "arches", wide: w * 0.9, tall: Math.max(3, h / 7) });
    s.cone(x, h + w * 0.18, z, w * 0.56, tip, roof, sides);
    s.ball(x, h + w * 0.18 + tip, z, w * 0.09, gold, w * 0.12, 5);
  };
  const clock = (x: number, y: number, z: number, r: number) => {
    s.at(x, y, z, 0, 1, () => {
      s.cut(flat(bow(0, 0, r * 1.16, r * 1.16, 0, PI * 1.9, 13)), 0, 0.25, dark);
      s.cut(flat(bow(0, 0, r, r, 0, PI * 1.9, 13)), 0.2, 0.4, white, { shine: 0.9 });
      s.tube([[0, 0, 0.5], [0, r * 0.75, 0.5]], r * 0.07, dark);
      s.tube([[0, 0, 0.5], [r * 0.5, -r * 0.15, 0.5]], r * 0.09, dark);
    });
  };
  const hall = (x: number, z: number, w: number, h: number, d: number, color: string, look: "windows" | "arches" = "arches", wide = 2.4, tall = 5) => {
    s.box(x, 0, z, w, h, d, color, { look, wide, tall, cut: 0.4 });
    s.box(x, h, z, w + 1, 0.8, d + 1, cream, { cut: 0.25 });
    s.box(x, 0, z, w + 1.4, 1.2, d + 1.4, cream, { cut: 0.2 });
  };
  const glass = (x: number, z: number, w: number, h: number, d: number, color: string, top: "flat" | "slope" | "crown" | "round" = "flat") => {
    const look = { look: "windows", wide: 1.5, tall: 2 } as const;
    if (top === "round") {
      s.stack(x, z, round(w / 2, 14), [[0, 1], [h * 0.8, 1], [h * 0.93, 0.86], [h, 0.55]], color, { ...look, smooth: true });
    } else {
      s.box(x, 0, z, w, h, d, color, { ...look, cut: Math.min(w, d) * 0.16 });
      if (top === "slope") s.stack(x, z, block(w * 0.96, d * 0.96, w * 0.14), [[h - 0.5, 1], [h + w * 0.55, 0.25, 0.9]], color, look);
      if (top === "crown") {
        s.box(x, h, z, w * 0.72, h * 0.09, d * 0.72, color, look);
        s.box(x, h * 1.09, z, w * 0.45, h * 0.07, d * 0.45, cream);
        s.tube([[x, h * 1.15, z], [x, h * 1.36, z]], 0.3, white, 4, 0.08);
      }
    }
  };
  /** Figure of rounded blocks on a hill or a gate. */
  const hill = (x: number, z: number, w: number, h: number, d: number, color: string, top = 0.12, lump = 0.12) =>
    s.stack(x, z, round(1, 14).map(([a, b], i) => [a * w * (1 + lump * Math.sin(i * 2.3)), b * d * (1 + lump * Math.cos(i * 1.7))]),
      [[-2, 1.08], [h * 0.3, 0.84], [h * 0.62, 0.56], [h * 0.88, top + 0.16], [h, top]], color, { soft: true });
  return { spire, clock, hall, glass, hill };
}

type Build = (s: Sculptor, t: ReturnType<typeof tools>) => void;

/** The signature view of each host city, by venue index. The front faces the
 * pitch; one unit is about two meters of toy city. */
const LANDMARKS: Build[] = [
  // 0 Houston: glass downtown and an original rocket garden.
  (s, { glass }) => {
    glass(-14, -6, 9, 30, 9, "#6fb4cf", "slope");
    glass(-2.5, -4, 10, 43, 10, "#4f9cc4", "crown");
    glass(10, -7, 10, 35, 10, "#83c6d2", "round");
    glass(21, -4, 8, 24, 9, "#7aa8d6", "slope");
    glass(4, 4, 7, 17, 6, "#e8c99a");
    s.at(-29, 0, 3, 0, 1.12, () => {
      s.stack(0, 0, round(2.2, 12), [[2.6, 0.72], [6, 1], [19, 1], [23, 0.82], [26.5, 0.42], [28.4, 0.01]], white, { soft: true });
      s.stack(0, 0, round(2.24, 12), [[13, 1.01], [15.4, 1.01]], "#e64f3c", { smooth: true, open: true });
      s.ball(0, 19.4, 1.65, 0.95, "#3f86c6", 0.95, 9);
      for (let i = 0; i < 4; i++)
        s.at(0, 0, 0, (i * PI) / 2 + 0.7, 1, () => s.cut([[1.6, 10], [5, 3.4], [5, 0], [1.7, 4]], -0.3, 0.3, "#e64f3c"));
      s.box(0, 0, 0, 9, 1.4, 7, "#9fb0be");
    });
  },
  // 1 Barcelona: the basilica's honeycomb towers.
  (s, { hall }) => {
    hall(0, -2, 24, 13, 10, "#e2ba83", "arches", 2.2, 6);
    for (let i = 0; i < 9; i++) {
      const k = Math.abs(i - 4), x = (i - 4) * 3.05, h = 40 - k * 4.4 - (i % 2) * 3, z = i % 2 ? -4 : 1.5;
      s.stack(x, z, round(1.75, 10), [[0, 1.12], [h * 0.4, 1], [h * 0.72, 0.78], [h * 0.92, 0.42], [h, 0.2]], i % 2 ? "#efcf9b" : "#e4bd85",
        { look: "arches", wide: 1.1, tall: 2.2, soft: true });
      s.ball(x, h + 0.7, z, 0.95, i % 2 ? "#e2574c" : gold, 1.2, 7);
    }
    s.gable(0, 13, 1.5, 11, 7, 7, "#efcf9b");
    s.cut(flat(bow(0, 0, 3, 8.5, 0, PI, 10)), 3, 4.6, "#6e5747");
    s.ball(0, 15.6, 5, 1.5, "#58b5c4", 1.5, 9);
  },
  // 2 London: Parliament, the clock tower and the big wheel.
  (s, { hall, spire, clock }) => {
    hall(-6, 0, 30, 11, 9, "#d9b77c", "arches", 1.7, 5.4);
    for (let i = 0; i < 9; i++) spire(-20 + i * 3.6, 4.4, 1.3, 13, 2.6, "#e6c78e", "#6f7f86", 6);
    spire(-20, -2, 5, 21, 6, "#d9b77c", "#5f7480", 4);
    s.box(13, 0, 0, 5.2, 27, 5.2, "#e0bd80", { look: "arches", wide: 1.3, tall: 5, cut: 0.5 });
    s.box(13, 27, 0, 6.2, 6, 6.2, "#efd096", { cut: 0.6 });
    clock(13, 30, 3.1, 2.3);
    s.stack(13, 0, block(6.4, 6.4, 0.5), [[33, 1], [36, 0.62], [37.4, 0.66], [38, 0.6], [43, 0.02]], "#4f6b72");
    s.at(-31, 0, -9, 0.16, 1, () => {
      s.tube(bow(0, 17, 14, 14, 0, PI * 2, 36), 0.45, white);
      s.tube(bow(0, 17, 12.6, 12.6, 0, PI * 2, 30), 0.22, "#d7e3ec", 3);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * PI * 2;
        if (i % 2) s.tube([[0, 17, 0], [Math.cos(a) * 14, 17 + Math.sin(a) * 14, 0]], 0.09, "#d7e3ec", 3);
        s.ball(Math.cos(a) * 15.3, 17 + Math.sin(a) * 15.3, 0, 1, "#7fd0e6", 0.8, 6, { shine: 0.5 });
      }
      for (const x of [-7, 7]) s.tube([[x, 0, 3], [0, 17, 0.6]], 0.55, white);
    });
  },
  // 3 Rio: Sugarloaf, the ridge monument with open arms, the cable car.
  (s, { hill }) => {
    hill(17, -13, 15, 25, 12, "#5f9d74", 0.3);
    hill(35, -10, 10, 13, 9, "#6fae7c", 0.4);
    hill(-19, -15, 22, 32, 17, "#548f6d", 0.05, 0.16);
    hill(-42, -12, 15, 17, 12, "#6aa77a", 0.3);
    s.at(-19, 31, -15, 0, 1.18, () => {
      s.box(0, -0.6, 0, 3, 2, 3, "#d8d4c6");
      s.stack(0, 0, round(1.15, 8), [[1.2, 1.15], [6, 0.8], [8.4, 1.05], [9.4, 0.5]], white, { soft: true });
      s.tube([[-6, 8.2, 0], [-1, 8.6, 0], [1, 8.6, 0], [6, 8.2, 0]], 0.62, white, 6);
      s.ball(0, 10.4, 0, 0.85, white, 1.05, 7);
    });
    s.tube([[17, 26, -13], [26, 19.5, -8], [36, 14, -6]], 0.12, dark, 3);
    s.box(26, 17, -8, 2.4, 1.9, 1.9, "#f7c843", { cut: 0.5 });
    ["#f6c667", "#ef8f7a", "#6fc6c1", "#f3dcae", "#e47f9c", "#8fc7e8", "#f4a65c"].forEach((c, i) =>
      s.box(-24 + i * 8, 0, 6 + (i % 2) * 2, 6.6, 8 + ((i * 3) % 5), 6, c, { look: "windows", wide: 1.7, tall: 2.3 }));
  },
  // 4 Buenos Aires: the Obelisk between pastel port houses.
  (s, { hall }) => {
    s.box(0, 0, 0, 9, 2.4, 9, "#e9dcc4", { cut: 0.5 });
    s.stack(0, 0, block(5, 5, 0.4), [[2.4, 1], [39, 0.66], [43.5, 0.02]], "#fbeccb");
    s.stack(0, 0, block(5.2, 5.2, 0.4), [[2.4, 1.5], [4, 1.5], [5, 1.02]], "#c98f5e");

    s.box(0, 33.5, 1.75, 1, 1.4, 0.3, dark, { cut: 0 });
    for (const k of [-1, 1]) {
      hall(k * 18, -3, 19, 12, 9, "#f0a6a6", "arches", 2.4, 5.6);
      s.stack(k * 18, -3, block(18, 8, 1), [[12.6, 1], [16.5, 0.72]], "#6e93a6", { look: "windows", wide: 4, tall: 4 });
      ["#ffd25e", "#e8655f", "#4fbcc4", "#f29a57", "#7f92d2"].forEach((c, i) =>
        s.box(k * (9.5 + i * 5.2), 0, 7.5, 4.8, 5.5 + ((i * 2 + (k > 0 ? 1 : 0)) % 3) * 1.4, 5, c, { look: "windows", wide: 1.7, tall: 2.6 }));
    }
  },
  // 5 Mexico City: the great stepped pyramid and the winged column.
  (s, { hall }) => {
    for (let k = 0; k < 6; k++)
      s.box(-7, k * 3.1, -6, 45 - k * 6.4, 3.15, 30 - k * 4, k % 2 ? "#e0b27a" : "#c98f5e", { look: "bands", tall: 1.55, cut: 0.3 });
    s.quad([[-10.6, 0, 11], [-3.4, 0, 11], [-3.4, 18.6, -1.6], [-10.6, 18.6, -1.6]], "#f6e3b4", { look: "bands", uv: [[0, 0], [1, 0], [1, 22], [0, 22]] });
    for (const k of [-1, 1]) s.tube([[-7 + k * 4.2, 0, 11.2], [-7 + k * 4.2, 18.6, -1.4]], 0.62, "#d9634e");
    s.box(-7, 18.6, -6, 10, 4.6, 7, "#f0cf95", { look: "arches", wide: 3.2, tall: 4.6 });
    s.box(-7, 23.2, -6, 11.6, 1.5, 8.4, "#d9634e", { cut: 0.3 });
    s.box(-7, 24.7, -6, 8, 2.4, 3, "#2f9e8f", { look: "bands", tall: 0.8, cut: 0.5 });
    s.box(25, 0, 2, 9, 2.4, 9, cream, { cut: 0.5 });
    s.stack(25, 2, round(1.5, 10), [[2.4, 1.7], [4, 1.1], [25, 0.86], [25.6, 1.6], [27, 1.6]], white, { smooth: true });
    s.at(25, 27, 2, 0, 1.25, () => {
      s.stack(0, 0, round(0.9, 8), [[0, 1.3], [2.6, 0.62], [3.8, 0.9], [4.6, 0.4]], gold, { soft: true });
      s.ball(0, 5.2, 0, 0.62, gold, 0.7, 7);
      s.tube([[0.6, 3.9, 0], [1.5, 6.8, 0]], 0.26, gold);
      for (const k of [-1, 1]) s.cut([[0, 2.6], [k * 3.4, 6.4], [k * 3.1, 3.4], [k * 1.2, 1.6]], -0.5, -0.2, "#ffd873");
    });
    hall(37, -6, 9, 9, 8, "#ef8f7a", "arches", 2.4, 5);
    hall(-37, -4, 11, 10, 8, "#4fb3ad", "arches", 2.4, 5);
  },
  // 6 Paris: the iron tower, with open air below its decks.
  (s, { hall }) => {
    const iron = "#a98260", trim = "#c79d74";
    const wide = (y: number) => 11.5 * (1 - y / 52) ** 2.1 + 0.75;
    const levels = [0, 5, 10, 13, 18, 23.5, 25, 31, 37, 43, 48];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
      s.tube(levels.map((y) => [a * wide(y), y, b * wide(y) * 0.8]), 1.45, iron, 4, 0.5);
    for (let i = 0; i + 1 < levels.length; i++) {
      const y = levels[i]!, n = levels[i + 1]!;
      for (const b of [0.8, -0.8]) {
        s.tube([[-wide(y), y, wide(y) * b], [i < 2 ? -wide(n) * 0.72 : wide(n), n, wide(n) * b]], 0.3, trim, 3);
        s.tube([[wide(y), y, wide(y) * b], [i < 2 ? wide(n) * 0.72 : -wide(n), n, wide(n) * b]], 0.3, trim, 3);
      }
    }
    for (const b of [1, -1]) s.tube(bow(0, 1, 9.6, 8.6, 0.12, PI - 0.12, 12, b * 7.8), 0.6, trim);
    s.box(0, 10, 0, 17.6, 2, 14.4, trim, { look: "arches", wide: 1.2, tall: 2, cut: 0.4 });
    s.box(0, 23.4, 0, 9, 1.6, 7.4, trim, { look: "arches", wide: 1.1, tall: 1.6, cut: 0.3 });
    s.box(0, 47.6, 0, 3, 2, 3, trim, { cut: 0.5 });
    s.tube([[0, 49, 0], [0, 56, 0]], 0.35, iron, 4, 0.1);
    for (const k of [-1, 1])
      for (const x of [21, 33]) {
        hall(k * x, -2, 11, 12, 9, "#f1e2c6", "windows", 1.9, 3);
        s.stack(k * x, -2, block(11, 9, 0.6), [[12.6, 1], [15.8, 0.84], [16.6, 0.6]], "#6d8399", { look: "windows", wide: 3.2, tall: 4 });
      }
  },
  // 7 Rome: the great amphitheatre with its broken rim.
  (s, { spire }) => {
    const oval = round(20, 40, 12), look = { look: "arches", wide: 2.6, tall: 6, smooth: true, open: true } as const;
    for (let k = 0; k < 3; k++) {
      s.stack(0, 0, oval, [[k * 6, 1 - k * 0.012], [k * 6 + 5.4, 1 - k * 0.012]], k % 2 ? "#ecd0a2" : "#e2c08c", look);
      s.stack(0, 0, oval, [[k * 6 + 5.4, 1.02], [k * 6 + 6, 1.02], [k * 6 + 6, 0.8]], "#f7e4bd", { smooth: true, open: true });
    }
    // The taller outer ring survives on one side only.
    for (let i = 0; i < 13; i++) {
      const a = -0.55 + i * 0.13, x = Math.sin(a) * -20, z = Math.cos(a) * 12;
      s.at(x, 18, z, -a, 1, () => s.box(0, 0, 0, 3, 5.6 - Math.max(0, i - 9) * 1.3, 1.6, "#e2c08c", { look: "windows", wide: 3, tall: 5.6, cut: 0.2 }));
    }
    for (const k of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        s.stack(k * (27 + i * 3.4), 3, round(0.75, 8), [[0, 1.3], [1, 1], [13, 0.86], [13.4, 1.4], [14.4, 1.4]], white, { smooth: true });
      }
      s.box(k * 30.4, 14.4, 3, 9.4, 2, 2.6, "#f7e4bd", { cut: 0.3 });
    }
    s.dome(33, 9, -14, 8, 10, "#8fa9a8");
    s.box(33, 0, -14, 16, 9, 12, "#ecd0a2", { look: "arches", wide: 2.4, tall: 4.5 });
    spire(33, -14, 2.2, 19, 3, "#f7e4bd", "#8fa9a8");
  },
  // 8 Madrid: the city palace with its slate towers.
  (s, { hall, spire }) => {
    hall(0, 0, 32, 15, 11, "#f3e6cd", "arches", 2.2, 5);
    s.stack(0, 0, block(31, 10, 1), [[15.6, 1], [19, 0.86, 0.5]], "#6b8792", { look: "windows", wide: 3.4, tall: 3.6 });
    for (const x of [-16, -7.5, 7.5, 16]) spire(x, 2.4, 4.6, Math.abs(x) > 10 ? 22 : 25, 8, "#f3e6cd", "#5f7f8d", 8);
    s.box(0, 0, 3, 9, 24, 8, "#fbf0da", { look: "arches", wide: 2.2, tall: 6 });
    s.dome(0, 24, 3, 4.2, 5, "#5f7f8d");
    s.tube([[0, 28.5, 3], [0, 34, 3]], 0.35, gold, 4, 0.08);
    s.ball(0, 19.6, 7.2, 1.7, gold, 1.7, 8);
    // Fountain in front.
    s.stack(0, 14, round(5, 12), [[0, 1], [2.6, 1.05]], "#dcd3c2", { smooth: true });
  },
  // 9 Munich: twin brick towers with copper caps.
  (s, { hall }) => {
    hall(0, -5, 18, 17, 20, "#c4896a", "arches", 2.6, 8);
    s.gable(0, 17.4, -5, 20, 11, 21, "#a4553f");
    for (const x of [-9.5, 9.5]) {
      s.box(x, 0, 4, 7, 33, 7, "#cf9270", { look: "arches", wide: 2.3, tall: 5.5, cut: 0.7 });
      s.box(x, 33, 4, 7.8, 1, 7.8, cream, { cut: 0.3 });
      s.stack(x, 4, round(3.5, 10), [[34, 0.96], [36.6, 0.96]], "#cf9270", { smooth: true });
      s.dome(x, 36.6, 4, 3.5, 8.6, "#4fa394", 0.42);
      s.ball(x, 45.2, 4, 0.5, gold, 0.9, 6);
    }
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const c = ["#f3d9a4", "#e8b7a0", "#b9d3c0"][i]!;
        s.box(k * (19 + i * 7.4), 0, 2, 6.8, 9 + i * 1.5, 8, c, { look: "windows", wide: 1.8, tall: 2.8 });
        s.gable(k * (19 + i * 7.4), 9 + i * 1.5, 2, 7.4, 6, 8.6, "#b2553f");
      }
  },
  // 10 Amsterdam: canal houses, bridge and a windmill.
  (s) => {
    const paint = ["#b5553f", "#e3b778", "#7a4a3c", "#d9d2c0", "#4f6f7f", "#c96a4b", "#f0dcae", "#8a4a45"];
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 6.3 - 4, h = 14 + ((i * 5) % 4) * 1.9, c = paint[i % 8]!;
      s.box(x, 0, 0, 6, h, 8, c, { look: "windows", wide: 1.6, tall: 3, cut: 0.15 });
      s.at(x, h, 0, 0, 1, () => {
        const w = 3.05;
        if (i % 3 === 0) s.cut([[-w, 0], [w, 0], [w, 1.4], [w * 0.7, 1.4], [w * 0.7, 2.8], [w * 0.4, 2.8], [w * 0.4, 4.3], [-w * 0.4, 4.3], [-w * 0.4, 2.8], [-w * 0.7, 2.8], [-w * 0.7, 1.4], [-w, 1.4]], 3, 4.1, c);
        else if (i % 3 === 1) s.cut([[-w, 0], [w, 0], ...flat(bow(0, 1.6, 1.7, 2.9, 0, PI, 8)), [-w, 0.8]], 3, 4.1, c);
        else s.cut([[-w, 0], [w, 0], [0.8, 4.2], [-0.8, 4.2]], 3, 4.1, c);
        s.gable(0, 0, -0.6, 6, 3.7, 7, "#6d4437");
        s.box(0, 1, 4.1, 1.2, 1.5, 0.3, white, { cut: 0.1 });
      });
    }
    s.box(0, -0.4, 9, 74, 0.6, 6, "#4fb0c4", { cut: 0 });
    for (const z of [6.4, 11.6]) s.tube(bow(-2, 0.4, 9, 3.6, 0.1, PI - 0.1, 10, z), 0.5, white);
    s.at(31, 0, 2, -0.2, 1.1, () => {
      s.stack(0, 0, round(5.6, 8), [[0, 1], [6, 0.86], [17, 0.56]], "#8a5a44", { look: "bands", tall: 1.4 });
      s.stack(0, 0, round(6.6, 8), [[6, 1], [6.6, 1]], cream);
      s.dome(0, 17, 0, 3.4, 3.4, "#4b5f63");
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + 0.55, c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): Point => [u * c - v * n, 17.6 + u * n + v * c, 4.6];
        s.tube([at(0, 0), at(13, 0)], 0.32, "#5b4334");
        s.quad([at(2.4, 0.2), at(12.6, 0.2), at(12.6, 2.6), at(2.4, 2.6)], white, { look: "lattice", uv: [[0, 0], [7, 0], [7, 1.6], [0, 1.6]] });
      }
    });
  },
  // 11 Lisbon: the river tower, a hill of tiled houses, a tram.
  (s, { hill }) => {
    hill(24, -16, 26, 13, 10, "#8fb079", 0.5);
    s.box(0, 0, 2, 25, 8, 14, "#f0dfbc", { look: "arches", wide: 3, tall: 7, cut: 0.6 });
    s.box(-2, 0, -2, 12, 27, 10, "#f6e8c8", { look: "arches", wide: 3.2, tall: 6.5, cut: 0.6 });
    for (let i = 0; i < 6; i++) s.box(-7.2 + i * 2.1, 27, 2.6, 1.3, 1.8, 1, "#f6e8c8", { cut: 0.1 });
    for (const [x, y, z] of [[-8, 24, 3], [4, 24, 3], [-12, 7, 8.6], [12, 7, 8.6]] as const) {
      s.stack(x, z, round(1.7, 8), [[y - 3, 0.4], [y - 1, 1], [y + 4, 1]], "#f0dfbc", { smooth: true });
      s.dome(x, y + 4, z, 2, 2.8, "#d9b98a", 0.1, 9);
    }
    ["#f4b7a2", "#fbe3a6", "#9fd0d8", "#f7f0e2", "#f09a7c", "#a9cfae"].forEach((c, i) => {
      const x = 17 + (i % 3) * 7, y = i < 3 ? 2 : 9, z = i < 3 ? 0 : -9;
      s.box(x, y - 3, z, 6.4, 9 + (i % 2) * 2, 6, c, { look: "windows", wide: 1.7, tall: 2.6 });
      s.stack(x, z, block(7, 6.6, 0.2), [[y + 6 + (i % 2) * 2, 1], [y + 8.4 + (i % 2) * 2, 0.3]], "#d2643f");
    });
    s.at(-24, 0, 6, 0, 1.25, () => {
      s.box(0, 0.8, 0, 10, 5, 4, "#ffcf3f", { look: "windows", wide: 1.7, tall: 5.6, cut: 0.7 });
      s.box(0, 5.8, 0, 9, 0.8, 3.4, white, { cut: 0.3 });
    });
    for (const k of [-1, 1]) s.tube([[k * 20 - 36, 0, -8], [k * 20 - 36, 26, -8]], 0.9, "#d9634e", 4, 0.6);
    s.tube([[-66, 20, -8], [-56, 26, -8], [-46, 16, -8], [-36, 13, -8], [-26, 16, -8], [-16, 26, -8], [-6, 18, -8]], 0.35, "#d9634e");
    s.box(-36, 10, -8, 62, 1.2, 3, "#d9634e", { cut: 0.2 });
  },
  // 12 Istanbul: a cascade of domes and slender minarets.
  (s, { hall }) => {
    const lead = "#7fa9b5";
    hall(0, 0, 30, 10, 19, "#efdfc4", "arches", 2.5, 5);
    s.stack(0, 0, round(9, 16), [[10, 1.12], [14, 1.05]], "#f6e9d0", { look: "arches", wide: 1.7, tall: 4, smooth: true });
    s.dome(0, 14, 0, 9.3, 9.5, lead, 0, 18);
    for (const [x, z, r] of [[-11, 3, 5.4], [11, 3, 5.4], [0, 8.5, 6], [-13, -5, 3.6], [13, -5, 3.6], [-7, 8, 2.8], [7, 8, 2.8]] as const)
      s.dome(x, 10, z, r, r * 0.95, lead, 0, 12);
    s.tube([[0, 23.4, 0], [0, 26.6, 0]], 0.3, gold, 4, 0.08);
    for (const [x, z] of [[-19, 7], [19, 7], [-19, -9], [19, -9]] as const) {
      s.stack(x, z, round(1.15, 9), [[0, 1.5], [3, 1.4], [5, 1], [20, 0.94], [20.6, 1.7], [21.6, 1.7], [21.6, 0.85], [28, 0.8], [28.5, 1.4], [29.3, 1.4], [29.3, 0.7], [33, 0.7]], "#f6e9d0", { smooth: true });
      s.cone(x, 33, z, 1.05, 6, lead, 9);
      s.ball(x, 39, z, 0.28, gold, 0.5, 5);
    }
  },
  // 13 Cairo: the pyramids behind an old gate.
  (s, { hall }) => {
    for (const [x, z, w, c] of [[-17, -20, 56, "#ecc887"], [25, -24, 43, "#e3ba78"], [46, -10, 22, "#efd095"]] as const) {
      s.stack(x, z, block(w, w, 0.3), [[-1, 1], [w * 0.5, 0.2]], c, { look: "bands", tall: 1.35 });
      s.stack(x, z, block(w, w, 0.3), [[w * 0.5, 0.2], [w * 0.625, 0.004]], "#f7e4b8", { look: "bands", tall: 1.35 });
    }
    hall(0, 8, 40, 4.6, 5, "#d9a874", "arches", 2.4, 4.4);
    for (let i = -9; i <= 9; i++) if (Math.abs(i) > 1) s.box(i * 2.1, 5.4, 10, 1.1, 1.1, 0.8, "#d9a874", { cut: 0.1 });
    s.box(0, 0, 9, 8, 7.6, 6, "#e6bb86", { look: "bands", tall: 1.8, cut: 0.5 });
    s.cut(flat(bow(0, 0, 2.2, 6, 0, PI, 10)), 11.9, 12.3, "#6d4c3a");
    for (const x of [-4.2, 4.2]) {
      s.stack(x, 9, round(1.3, 9), [[0, 1], [9.4, 0.86], [9.8, 1.3], [10.5, 1.3]], "#efcf9b", { smooth: true });
      s.dome(x, 10.5, 9, 1.4, 3, "#4fa394", 0.25, 10);
    }
  },
  // 14 Cape Town: the table mountain, bright houses, the cable car.
  (s) => {
    // Green foothills, a long furrowed cliff, a flat top, and a peak on each side.
    const rim = (w: number, d: number, k: number) => round(1, 30).map(([a, b], i) =>
      [a * w * (1 + k * Math.sin(i * 2.7) + k * 0.6 * Math.sin(i * 5.1)), b * d * (1 + k * 2.2 * Math.cos(i * 3.1))] as [number, number]);
    s.stack(-3, -18, rim(56, 20, 0.03), [[-2, 1.1], [5, 0.94], [10, 0.86], [15, 0.79]], "#6f9d70", { soft: true, open: true });
    s.stack(-3, -18, rim(44, 13, 0.07), [[12, 1.04], [17, 0.97], [25, 0.93], [27, 0.9]], "#a59c8b", { open: true });
    s.stack(-3, -18, rim(44, 13, 0.07), [[26.8, 0.91], [28.4, 0.86], [28.9, 0.7]], "#9fbb84", { soft: true });
    s.stack(-44, -8, round(12, 14), [[-2, 1.5], [7, 1], [14, 0.5], [19, 0.36], [22, 0.1]], "#7ba277", { soft: true });
    s.stack(42, -14, rim(15, 11, 0.05), [[-2, 1.5], [9, 1], [18, 0.55], [25, 0.2], [27, 0.05]], "#84a07c", { soft: true });
    s.tube([[22, 29, -14], [38, 12, 0]], 0.12, dark, 3);
    s.box(29, 19.4, -8, 2.6, 2.2, 2.2, "#ef5d4f", { cut: 0.6 });
    ["#ef7f9c", "#58c3b8", "#ffcf52", "#7cb7ea", "#f59158", "#a884cf", "#8fce7f", "#f4b3c5", "#4fa7c9"].forEach((c, i) => {
      const x = (i - 4) * 6.6;
      s.box(x, 0, 5, 6, 7 + (i % 2) * 1.6, 6, c, { look: "windows", wide: 2, tall: 3.4 });
      s.at(x, 7 + (i % 2) * 1.6, 8, 0, 1, () => s.cut([[-2.4, 0], [2.4, 0], [1.5, 1.2], [0.7, 1.8], [-0.7, 1.8], [-1.5, 1.2]], -0.4, 0.2, white));
    });
  },
  // 15 Tokyo: the red lattice tower and a tiled temple.
  (s, { glass }) => {
    const red = "#f2442a";
    const wide = (y: number) => 9.5 * (1 - y / 46) ** 1.7 + 0.8;
    const levels = [0, 6, 12, 17, 22, 27, 32, 38, 44];
    for (let i = 0; i + 1 < levels.length; i++) {
      const y = levels[i]!, n = levels[i + 1]!, c = i % 4 === 2 ? white : red;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
        s.tube([[a * wide(y), y, b * wide(y) * 0.8 - 5], [a * wide(n), n, b * wide(n) * 0.8 - 5]], 1.3 - i * 0.09, c, 4, 1.2 - i * 0.09, 0.6);
      for (const b of [0.8, -0.8]) {
        s.tube([[-wide(y), y, wide(y) * b - 5], [wide(n), n, wide(n) * b - 5]], 0.42, c, 3, 0.42, 0.45);
        s.tube([[wide(y), y, wide(y) * b - 5], [-wide(n), n, wide(n) * b - 5]], 0.42, c, 3, 0.42, 0.45);
      }
    }
    s.box(0, 16, -5, 11, 4, 10, white, { look: "windows", wide: 1.2, tall: 2, cut: 0.8, shine: 0.25 });
    s.box(0, 31, -5, 5, 2.4, 5, white, { look: "windows", wide: 1, tall: 2.4, cut: 0.5, shine: 0.25 });
    s.tube([[0, 44, -5], [0, 55, -5]], 0.5, white, 5, 0.12);
    glass(21, -8, 9, 24, 9, "#7fa8cf", "slope");
    glass(31, -4, 8, 17, 8, "#c9b8d8", "crown");
    s.at(-24, 0, 2, 0.12, 1, () => {
      s.box(0, 0, 0, 16, 2, 11, "#d8cdb8", { cut: 0.4 });
      for (let k = 0; k < 3; k++) {
        const w = 13 - k * 3.2, y = 2 + k * 6.2;
        s.box(0, y, 0, w, 4, w * 0.7, "#d1553f", { look: "arches", wide: 2.2, tall: 4, cut: 0.2 });
        s.stack(0, 0, block(w + 6.5, w * 0.7 + 6, 0.6), [[y + 3.7, 1.02], [y + 4.3, 0.98], [y + 5.1, 0.74], [y + 6.4, 0.46]], "#3f5f70", { look: "bands", tall: 0.6 });
      }
      s.tube([[0, 20, 0], [0, 26, 0]], 0.3, gold, 4, 0.1);
    });
  },
  // 16 Seoul: the palace gate and the tower on the hill.
  (s, { hill, glass }) => {
    hill(24, -15, 22, 17, 13, "#6f9f85", 0.2);
    s.stack(24, -15, round(1.5, 10), [[15, 1.4], [33, 0.8]], white, { smooth: true });
    s.stack(24, -15, round(4.2, 14), [[33, 0.5], [34.4, 1], [37.4, 1], [39, 0.6]], "#6fb3c6", { look: "windows", wide: 1.4, tall: 1.6, smooth: true });
    s.tube([[24, 39, -15], [24, 51, -15]], 0.7, "#ef6b52", 5, 0.12);
    s.box(0, 0, 0, 32, 9, 12, "#e4d8c0", { look: "bands", tall: 1.8, cut: 0.4 });
    for (const x of [-9, 0, 9]) s.cut(flat(bow(x, 0, 2.5, x ? 5.6 : 6.6, 0, PI, 10)), 5.9, 6.3, "#5a4a48");
    for (let k = 0; k < 2; k++) {
      const w = 27 - k * 6, y = 9 + k * 7.2;
      s.box(0, y, 0, w - 4, 4, 7.5, "#b9503f", { look: "arches", wide: 2.6, tall: 4, cut: 0.2 });
      s.box(0, y + 3.2, 0, w - 2, 1, 9, "#3f9a86", { cut: 0.2 });
      // Eaves that turn up at the corners.
      const eave = (a: number) => y + 4.2 + (Math.abs(a) ** 3) * 1.5;
      for (const f of [1, -1])
        for (let i = 0; i < 8; i++) {
          const a = -1 + i / 4, b = a + 0.25, r = w / 2 + 2.4;
          const low: Point[] = [[a * r, eave(a), f * 8], [b * r, eave(b), f * 8], [b * r * 0.74, y + 7.4, f * 1.2], [a * r * 0.74, y + 7.4, f * 1.2]];
          s.quad(f > 0 ? low : [low[1]!, low[0]!, low[3]!, low[2]!], "#3d6470", { look: "bands", uv: [[0, 0], [0, 0], [0, 5], [0, 5]] });
          s.quad(f > 0 ? [low[1]!, low[0]!, [a * r * 0.9, eave(a) - 0.6, 6], [b * r * 0.9, eave(b) - 0.6, 6]] : [low[0]!, low[1]!, [b * r * 0.9, eave(b) - 0.6, -6], [a * r * 0.9, eave(a) - 0.6, -6]], "#3f9a86");
        }
      s.box(0, y + 7, 0, w * 0.78, 1.2, 2.6, "#2f4c58", { cut: 0.3 });
    }
    glass(-26, -7, 9, 25, 9, "#86b6cf", "round");
    glass(-36, -3, 8, 18, 8, "#b9c9d8", "slope");
  },
  // 17 Manchester: the town hall tower, mills and chimneys.
  (s, { hall, spire, clock }) => {
    hall(0, 0, 34, 12, 11, "#cda274", "arches", 2.2, 5.6);
    for (const x of [-15, -8, 8, 15]) {
      s.gable(x, 12.6, 2, 6, 6, 8, "#5f6f78");
      s.at(x, 12.4, 0, 0, 1, () => s.cut([[-3, 0], [3, 0], [0, 6.4]], 5.2, 6.1, "#dcb586"));
    }
    s.box(0, 0, 1, 7.4, 30, 7.4, "#d6ac7c", { look: "arches", wide: 1.9, tall: 6, cut: 0.6 });
    clock(0, 25.5, 4.7, 2.3);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) spire(a * 3.4, 1 + b * 3.4, 1.5, 32, 3.4, "#dcb586", "#5f6f78", 6);
    s.stack(0, 1, round(3.2, 8), [[30, 1], [34, 0.94], [46, 0.03]], "#5f6f78");
    for (const k of [-1, 1]) {
      s.box(k * 28, 0, -4, 16, 15, 11, "#b4583f", { look: "windows", wide: 1.9, tall: 3 });
      for (let i = 0; i < 4; i++) s.gable(k * 28 - 6 + i * 4, 15, -4, 4, 2.6, 11, "#7d8c94");
      s.stack(k * 33, -9, round(1.5, 9), [[0, 1.2], [31, 0.8], [31.4, 1.1], [33, 1.1]], "#a34c37", { smooth: true });
    }
  },
  // 18 Milan: the cathedral of a hundred spires and the glass arcade.
  (s, { spire }) => {
    const face: [number, number][] = [[-15, 0], [15, 0], [15, 13], [10.5, 14.6], [10.5, 17], [6, 18.6], [6, 21], [0, 25], [-6, 21], [-6, 18.6], [-10.5, 17], [-10.5, 14.6], [-15, 13]];
    s.cut(face, -12, 4, "#f6ead6", { look: "arches", wide: 3, tall: 6.2 });
    for (const x of [-15, -10.5, -6, 6, 10.5, 15]) spire(x, 4.4, 1.7, 23 - Math.abs(x) * 0.5, 6, white, white, 6);
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) spire(k * 13, -1 - i * 2.6, 1, 16, 5, white, white, 5);
    spire(0, -4, 3, 32, 10, white, white, 8);
    s.ball(0, 43, -4, 0.7, gold, 1.5, 6, { shine: 0.5 });
    s.cut(flat(bow(0, 0, 2, 6, 0, PI, 8)), 4, 4.4, "#7c6a5e");
    s.ball(0, 12, 4, 2, "#5f9fc0", 2, 10);
    for (const k of [-1, 1]) {
      s.box(k * 27, 0, 1, 15, 12, 15, "#efc68c", { look: "arches", wide: 2.6, tall: 6 });
      s.at(k * 27, 12, 1, 0, 1, () => s.cut(flat(bow(0, 0, 5, 5, 0, PI, 10)), -8, 8, "#86c0cc", { look: "lattice", wide: 1.2, tall: 1.2 }));
    }
  },
  // 19 Liverpool: the paired clock towers on the waterfront.
  (s, { hall, clock }) => {
    hall(0, 0, 32, 20, 12, "#e6d3b0", "windows", 2.1, 3.4);
    for (const x of [-11, 11]) {
      s.box(x, 0, 1, 7, 31, 7.6, "#efdfbf", { look: "arches", wide: 2.2, tall: 5, cut: 0.7 });
      clock(x, 26.6, 4.9, 2.4);
      s.stack(x, 1, round(3, 10), [[31, 1], [36, 0.94], [36.4, 1.15], [37.2, 1.15]], "#efdfbf", { look: "arches", wide: 1.7, tall: 5, smooth: true });
      s.dome(x, 37.2, 1, 2.9, 3.4, "#4fa394");
      // A bird with half-open wings, an original shape.
      s.at(x, 40.6, 1, x > 0 ? 0.5 : -0.5, 1, () => {
        s.ball(0, 1.8, 0, 0.8, "#4fa394", 1.7, 7);
        s.cut([[0, 1.2], [3, 4.6], [2.6, 2.2], [0.4, 0.4]], -0.2, 0.2, "#4fa394");
        s.cut([[0, 1.2], [-3, 4.6], [-2.6, 2.2], [-0.4, 0.4]], -0.2, 0.2, "#4fa394");
      });
    }
    for (const k of [-1, 1]) {
      s.box(k * 27, 0, -1, 17, 12, 13, "#b6573e", { look: "arches", wide: 2.6, tall: 4 });
      s.stack(k * 27, -1, block(17.6, 13.6, 0.3), [[12, 1], [14.6, 0.7]], "#6d7f8a");
    }
    s.tube([[-40, 0, 8], [-40, 14, 8]], 0.5, "#d9d2c0");
    s.ball(-40, 15, 8, 1.3, "#ffdf8a", 1.3, 7, { shine: 1 });
  },
  // 20 New York: stepped towers and water tanks.
  (s, { glass }) => {
    const steps = (x: number, z: number, w: number, h: number, c: string) => {
      const look = { look: "windows", wide: 1.35, tall: 2 } as const;
      s.box(x, 0, z, w, h * 0.52, w, c, look);
      s.box(x, h * 0.52, z, w * 0.78, h * 0.26, w * 0.78, c, look);
      s.box(x, h * 0.78, z, w * 0.56, h * 0.16, w * 0.56, c, look);
      s.box(x, h * 0.94, z, w * 0.36, h * 0.08, w * 0.36, cream);
    };
    steps(0, -2, 13, 47, "#c9b49a");
    s.dome(0, 47.8, -2, 2.3, 4, "#9fb8c2", 0, 10);
    s.tube([[0, 51, -2], [0, 60, -2]], 0.4, white, 5, 0.08);
    steps(-15, 1, 9, 33, "#a9836d");
    steps(27, -2, 9, 29, "#b89678");
    glass(14, -5, 9, 40, 9, "#6fa6c6", "slope");
    glass(-26, -5, 9, 37, 9, "#7fb7c4", "crown");
    glass(38, -6, 8, 24, 8, "#8aa5c4");
    glass(-37, -2, 8, 22, 8, "#c78e74");
    for (const [x, y, z] of [[-15, 33.5, 1], [7, 17.5, 9], [-31, 22, 6]] as const) {
      if (y < 30) s.box(x, 0, z, 7, y, 6, "#b4604a", { look: "windows", wide: 1.7, tall: 2.7 });
      for (const k of [-1, 1]) s.tube([[x + k, y, z], [x + k, y + 1.8, z]], 0.16, dark, 3);
      s.stack(x, z, round(1.7, 9), [[y + 1.6, 1], [y + 4.4, 0.96], [y + 6, 0.05]], "#8f6148", { smooth: true });
    }
  },
  // 21 Sydney: white sails in front of the harbour bridge.
  (s) => {
    const steel = "#5f7387";
    const arch = (lift: number) => bow(0, 10, 38, lift, 0, PI, 20, -17);
    const top = arch(26), low = arch(18);
    for (const z of [0, 5]) {
      s.tube(top.map(([x, y, w]) => [x, y, w + z]), 0.75, steel);
      s.tube(low.map(([x, y, w]) => [x, y, w + z]), 0.55, steel);
    }
    top.forEach(([x, y], i) => {
      const b = low[i]!, n = low[Math.min(20, i + 1)]!;
      s.tube([[x, y, -12], [b[0], b[1], -12]], 0.24, steel, 3);
      if (i < 20) s.tube([[x, y, -12], [n[0], n[1], -12]], 0.2, steel, 3);
      if (y > 12) s.tube([[b[0], b[1], -12], [b[0], 10, -12]], 0.16, steel, 3);
    });
    s.box(0, 9, -14.5, 92, 1.5, 7, steel, { cut: 0.2 });
    for (const x of [-40, 40]) s.box(x, 0, -14.5, 5.5, 20, 9, "#d8c3a0", { look: "bands", cut: 0.6 });
    s.box(0, 0, 4, 44, 3, 17, "#d9b08c", { look: "bands", cut: 0.6 });
    // Shells in profile, like overlapping fins: a full back and a hollow front.
    const shell = (x: number, z: number, h: number, way: number) => {
      const back = Array.from({ length: 8 }, (_, i): [number, number] => {
        const t = i / 7;
        return [way * h * (-0.52 + 0.98 * t ** 1.5), h * Math.sin((t * PI) / 2) ** 0.9];
      });
      const front = Array.from({ length: 5 }, (_, i): [number, number] => {
        const t = 1 - (i + 1) / 5;
        return [way * h * (0.14 + 0.32 * t ** 1.7), h * t];
      });
      s.at(x, 3, z, 0, 1, () => {
        s.cut([...back, ...front], -1.6, 1.6, white);
        s.cut([...back.slice(2), ...front.slice(0, 2)].map(([u, v]) => [u * 0.99 - way * h * 0.02, v * 0.94]), 1.6, 1.75, "#e6eef2");
        s.cut([front[0]!, front[2]!, front[4]!, [way * h * 0.02, 0]], 1, 1.7, "#8fb9c9");
      });
    };
    [[-16, 11.5, 14], [-8.5, 9, 19.5], [1, 6.5, 16], [11, 10.5, 15], [17.5, 8, 11.5]].forEach(([x, z, h]) => shell(x!, z!, h!, 1));
    shell(-20.5, 8, 9, -1);
    shell(21.5, 11, 7, 1);
  },
  // 22 Marrakech: the great minaret above ochre walls.
  (s, { hall }) => {
    const clay = "#dd9b6d";
    s.box(0, 0, -2, 9, 33, 9, clay, { look: "arches", wide: 3, tall: 7.6, cut: 0.4 });
    s.box(0, 30, -2, 9.6, 2.6, 9.6, "#3f9a92", { look: "lattice", wide: 1.3, tall: 1.3, cut: 0.2 });
    for (let i = -2; i <= 2; i++) s.box(i * 2.1, 33, 2.2, 1.2, 1.8, 0.8, clay, { cut: 0.1 });
    s.box(0, 32.6, -2, 5, 8, 5, clay, { look: "arches", wide: 2.4, tall: 6, cut: 0.3 });
    s.dome(0, 40.6, -2, 2.4, 3, "#f0c987");
    [43.8, 45.2, 46.3].forEach((y, i) => s.ball(0, y, -2, 0.85 - i * 0.2, gold, 0.8 - i * 0.18, 7));
    for (const k of [-1, 1]) {
      hall(k * 22, 0, 32, 9, 10, "#d58a5f", "arches", 3.2, 7);
      for (let i = -7; i <= 7; i++) s.box(k * 22 + i * 2.15, 9.8, 5, 1.2, 1.5, 0.8, "#d58a5f", { cut: 0.1 });
      s.box(k * 38, 0, 1, 7, 14, 9, clay, { look: "windows", wide: 3.4, tall: 5 });
      s.dome(k * 15, 9.8, -2, 3.6, 4, "#3f9a92", 0.12);
    }
    s.box(0, 0, 6, 11, 12, 4, "#e8ab7b", { cut: 0.4 });
    s.cut(flat(bow(0, 3, 3.1, 5.4, -0.5, PI + 0.5, 12)), 8, 8.3, "#6b3f35");
  },
  // 23 Berlin: the gate with its chariot and the television tower.
  (s) => {
    const stone = "#e6b877", copper = "#2f8f80";
    for (let i = 0; i < 6; i++)
      for (const z of [3, -3])
        s.stack((i - 2.5) * 5.6, z, round(1.15, 9), [[0, 1.35], [1, 1.35], [1, 1], [13, 0.86], [13.4, 1.3], [14.4, 1.3]], stone, { smooth: true });
    // Deep shade between the columns.
    for (let i = 0; i < 5; i++) s.box((i - 2) * 5.6, 0, -4.4, 5.8, 14.4, 0.6, i === 2 ? "#5f7fa0" : "#54465a", { cut: 0 });
    s.box(0, 14.4, 0, 33, 3.4, 10, stone, { cut: 0.4 });
    s.box(0, 17.8, 0, 35, 1, 11.6, cream, { cut: 0.3 });
    s.box(0, 18.8, 0, 17, 3, 8, stone, { look: "bands", tall: 1, cut: 0.4 });
    s.at(0, 21.8, 0, 0, 1.15, () => {
      for (const x of [-3, -1, 1, 3]) {
        s.ball(x, 2.4, 2, 0.85, copper, 0.95, 7);
        s.tube([[x, 0, 2.6], [x, 2.2, 2]], 0.3, copper);
        s.tube([[x, 2.6, 2.4], [x, 4.6, 3.4]], 0.5, copper, 5, 0.3);
      }
      s.stack(0, -1.4, round(1, 8), [[0, 1.4], [4, 0.8], [5.4, 0.7]], copper, { soft: true });
      s.ball(0, 6.4, -1.4, 0.7, copper, 0.8, 7);
      s.tube([[0.9, 3, -1.2], [1.9, 9.4, -1.2]], 0.16, gold);
      s.cut([[0, 4], [3.6, 6.6], [2.8, 3.6]], -1.9, -1.6, copper);
      s.cut([[0, 4], [-3.6, 6.6], [-2.8, 3.6]], -1.9, -1.6, copper);
    });
    s.stack(29, -12, round(1.7, 10), [[0, 2], [6, 1.1], [34, 0.62]], "#a9b9c6", { smooth: true });
    s.ball(29, 36, -12, 4.6, "#7fa3bd", 4.6, 14, { look: "windows", wide: 1.4, tall: 1.6, shine: 0.1 });
    s.stack(29, -12, round(0.8, 7), [[40, 1.1], [46, 0.7], [58, 0.12]], "#e8452f", { smooth: true });
    for (const k of [-1, 1]) s.box(k * 24, 0, 0, 11, 11, 9, "#d9c7a4", { look: "windows", wide: 2, tall: 3.2 });
  },
];

/** Scale that brings each silhouette to a similar height above the stand. */
const SIZE = [1.5, 1.5, 1.5, 1.36, 1.4, 1.5, 1.3, 1.6, 1.6, 1.4, 1.6, 1.55, 1.6, 1.6, 1.6, 1.25, 1.3, 1.4, 1.45, 1.4, 1.22, 1.45, 1.4, 1.25];

/** Half the width that the landmark itself takes. */
export const LANDMARK_HALF = 60;
export function buildLandmark(s: Sculptor, city: number) {
  const size = SIZE[city]!;
  s.at(0, 1, -184, 0, size, () => LANDMARKS[city]!(s, tools(s)));
}

import * as T from "three";
import type { Mood } from "./mood.ts";
import { block, round, type Sculptor } from "./venue-kit.ts";
import { buildLandmark, LANDMARK_HALF } from "./venue-landmarks.ts";

type Character = {
  /** Walls, near to far, then roofs. */
  walls: string[];
  roof: string;
  /** Shape of the common house. */
  home: "terrace" | "gable" | "block" | "tower" | "clay";
  tree: "round" | "palm" | "cypress" | "fir" | "blossom";
  leaf: [string, string];
  ground: string;
};
const cities: Record<number, Partial<Character> & { walls: string[] }> = {
  0: { walls: ["#7fb9d2", "#f1d7a8", "#8fcdd3", "#e79d74"], home: "tower" },
  1: { walls: ["#f0c98f", "#f6dfb5", "#dd9b70", "#e9b48b"], roof: "#c9633f", home: "terrace", tree: "palm" },
  2: { walls: ["#b8604a", "#ead9ba", "#c58b6a", "#8fa0a8"], roof: "#566c78", home: "terrace" },
  3: { walls: ["#ffcf6a", "#f49b8f", "#77cbc2", "#fff0d4"], home: "block", tree: "palm" },
  4: { walls: ["#f6cc80", "#f0a0a8", "#a3cbe0", "#fae6c6"], roof: "#8aa3b5", home: "terrace" },
  5: { walls: ["#e2705a", "#f5c552", "#49aca9", "#ef7fae"], home: "clay", tree: "palm" },
  6: { walls: ["#efe0c4", "#f8ebd4", "#dccfb8", "#e8d3b2"], roof: "#6d8399", home: "terrace" },
  7: { walls: ["#ecb580", "#f4d4a4", "#dc8d72", "#e9c08e"], roof: "#c5603f", home: "terrace", tree: "cypress", leaf: ["#4d7a4a", "#5f8f50"] },
  8: { walls: ["#f0c998", "#eaae7e", "#f3e3cc", "#dd9478"], roof: "#c2664a", home: "terrace" },
  9: { walls: ["#f5d7a6", "#f3b9a2", "#cfe0c4", "#f0e6c8"], roof: "#b5533d", home: "gable", tree: "fir" },
  10: { walls: ["#b9583f", "#e3b778", "#7a4a3c", "#ded6c2"], roof: "#6d4437", home: "gable" },
  11: { walls: ["#f8dfa4", "#f4b3a0", "#a9d6dc", "#fff2de"], roof: "#d2643f", home: "terrace", tree: "palm" },
  12: { walls: ["#eec8a4", "#dc937c", "#eadfc4", "#c8a98c"], roof: "#c9714f", home: "terrace", tree: "cypress" },
  13: { walls: ["#ecc284", "#dda468", "#f6d7a2", "#e7b67c"], home: "clay", tree: "palm" },
  14: { walls: ["#f8b3c4", "#7dcdc3", "#ffcd68", "#8fbce8"], home: "terrace", roof: "#e9e2d2" },
  15: { walls: ["#ece2d6", "#c6d4e4", "#e9b0a8", "#9fb3cc"], home: "tower", tree: "blossom", leaf: ["#f0a3bb", "#f9c4d2"] },
  16: { walls: ["#ecdcc2", "#c2d2de", "#efb48c", "#a9bccb"], home: "tower", tree: "fir" },
  17: { walls: ["#b9604a", "#c4826a", "#d8a676", "#8f6a60"], roof: "#5f6f78", home: "terrace" },
  18: { walls: ["#ecdab6", "#dcbba4", "#e6b98a", "#c3d6d2"], roof: "#c0694c", home: "terrace", tree: "cypress" },
  19: { walls: ["#bb6750", "#dd9f7c", "#d9c4a4", "#9c6a5a"], roof: "#5c6c76", home: "terrace" },
  20: { walls: ["#c4806a", "#a9bccb", "#dcbd9c", "#8fa8bf"], home: "tower" },
  21: { walls: ["#f3d6a6", "#8fc4d4", "#e6a988", "#d5e6e6"], home: "tower", tree: "palm" },
  22: { walls: ["#dd9672", "#edba8c", "#cf8058", "#e4a87c"], home: "clay", tree: "palm" },
  23: { walls: ["#e4cda8", "#cdbfb0", "#d9a88a", "#b9c8c4"], roof: "#8a5a4a", home: "terrace", tree: "fir" },
};

/** Host city behind the stands, in layers: trees, near streets, the landmark
 * and a pale far skyline. Farther layers take more of the air's color. */
export function buildCity(s: Sculptor, city: number, mood: Mood) {
  const c: Character = {
    roof: "#5f7480", home: "block", tree: "round",
    leaf: ["#3f8550", "#5d9f52"], ground: "#8fae86", ...cities[city]!,
  };
  let seed = city * 7349 + 137;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const air = mood.fog.color;
  const pale = (hex: string, amount: number) => `#${new T.Color(hex).lerp(air, amount).getHexString()}`;
  buildLandmark(s, city);

  const house = (w: number, h: number, d: number, wall: string, roof: string, far: boolean) => {
    const look = { look: "windows", wide: far ? 2.4 : 1.9, tall: far ? 3.2 : 2.8 } as const;
    const kind = c.home;
    if (kind === "tower" || (far && kind === "block")) {
      const pick = rand();
      if (pick < 0.25) {
        s.stack(0, 0, round(w * 0.55, 12), [[0, 1], [h * 0.9, 1], [h, 0.7]], wall, { ...look, smooth: true });
        return;
      }
      s.box(0, 0, 0, w, h * 0.86, d, wall, { ...look, cut: w * 0.12 });
      if (pick < 0.6) s.box(0, h * 0.86, 0, w * 0.7, h * 0.14, d * 0.7, wall, { ...look, cut: w * 0.1 });
      else s.stack(0, 0, block(w * 0.96, d * 0.96, w * 0.1), [[h * 0.86, 1], [h, 0.3, 0.9]], wall, look);
      return;
    }
    s.box(0, 0, 0, w, h, d, wall, { ...look, cut: 0.35 });
    if (kind === "gable") {
      s.gable(0, h, 0, w + 0.8, w * 0.75, d + 0.6, roof);
    } else if (kind === "terrace") {
      s.box(0, h - 0.1, 0, w + 0.9, 0.7, d + 0.9, pale("#fbeccb", far ? 0.4 : 0), { cut: 0.2 });
      s.stack(0, 0, block(w, d, 0.3), [[h + 0.5, 1], [h + 3, 0.74]], roof, { look: "windows", wide: 3, tall: 3.4 });
      if (rand() < 0.5) s.box(w * 0.3, h + 1, 0, 0.9, 3.4, 0.9, wall, { cut: 0.1 });
    } else {
      s.box(0, h, 0, w + 0.5, 0.6, d + 0.5, roof, { cut: 0.15 });
      if (rand() < 0.5) s.box(w * 0.15, h + 0.5, 0, w * 0.45, 2.6, d * 0.5, wall, look);
      if (kind === "clay" && rand() < 0.35) s.dome(0, h + 0.6, 0, w * 0.34, w * 0.36, pale("#f6e3bd", far ? 0.4 : 0), 0, 10);
    }
  };
  // Near streets show only where the bowl is low.
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rand() * 0.05,
      turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    if (turn > 1.05) continue;
    for (const row of [0, 1]) {
      const r = 176 + row * 15 + rand() * 4, x = Math.sin(a + row * 0.07) * r, z = -Math.cos(a + row * 0.07) * r;
      if (Math.abs(x) < LANDMARK_HALF && z < -140) continue;
      const w = 9 + rand() * 5;
      s.at(x, -1, z, -a, 1, () => house(w, 13 + rand() * 9 + row * 7, 9, c.walls[(i + row) % 4]!, c.roof, false));
    }
  }
  // Far skyline: a little of the air is already in the paint.
  const tallCity = c.home === "tower";
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rand() * 0.06,
      turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const side = turn > 0.85;
    // Behind the high stands only towers reach into view.
    if (side && i % 2) continue;
    const r = 214 + rand() * 12, w = 9 + rand() * 7;
    const h = side ? 38 + rand() * (tallCity ? 32 : 14) : 17 + rand() * (tallCity ? 26 : 12);
    s.at(Math.sin(a) * r, -1, -Math.cos(a) * r, -a, 1, () => {
      const wall = pale(c.walls[(i * 3 + 1) % 4]!, 0.36), roof = pale(c.roof, 0.36);
      if (side && !tallCity) {
        // A slim old tower instead of an office block.
        s.box(0, 0, 0, 6, h, 6, wall, { look: "arches", wide: 2.6, tall: 6, cut: 0.5 });
        if (i % 4) s.stack(0, 0, block(7, 7, 0.4), [[h, 1], [h + 1, 1], [h + 9, 0.02]], roof);
        else s.dome(0, h, 0, 3.4, 5, roof, 0.2, 10);
      } else house(w, h, 9, wall, roof, true);
    });
  }
  // Streets and parks around the ground.
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, b = ((i + 1) / 48) * Math.PI * 2, m = (a + b) / 2;
    const mx = Math.sin(m) * 180, mz = -Math.cos(m) * 180;
    s.at(mx, 0, mz, 0, 1, () => {
      const p = (t: number, r: number): [number, number, number] => [Math.sin(t) * r - mx, -1.2, -Math.cos(t) * r - mz];
      s.quad([p(a, 138), p(b, 138), p(b, 236), p(a, 236)], c.ground);
    });
  }
  const tree = (x: number, z: number, size: number) => {
    const [deep, light] = c.leaf;
    s.at(x, -1, z, rand() * 6, size, () => {
      const h = 6 + rand() * 2;
      if (c.tree === "palm") {
        const lean = (rand() - 0.5) * 3;
        s.tube([[0, 0, 0], [lean * 0.3, h * 0.6, 0], [lean, h * 1.45, 0]], 0.42, "#a5805a", 5, 0.26);
        for (let k = 0; k < 7; k++)
          s.at(lean, h * 1.45, 0, (k / 7) * Math.PI * 2, 1, () => {
            const w = 0.85, frond = (y0: number, z0: number, y1: number, z1: number, a: number, b: number) => {
              s.quad([[-a, y0 - 0.3, z0], [0, y0, z0], [0, y1, z1], [-b, y1 - 0.3, z1]], k % 2 ? deep : light, { normals: [[-0.5, 1, 0], [0, 1, 0], [0, 1, 0.3], [-0.5, 1, 0.3]] });
              s.quad([[0, y0, z0], [a, y0 - 0.3, z0], [b, y1 - 0.3, z1], [0, y1, z1]], k % 2 ? deep : light, { normals: [[0, 1, 0], [0.5, 1, 0], [0.5, 1, 0.3], [0, 1, 0.3]] });
              s.quad([[a, y0 - 0.3, z0], [-a, y0 - 0.3, z0], [-b, y1 - 0.3, z1], [b, y1 - 0.3, z1]], deep);
            };
            frond(0, 0, 0.7, 2.4, w * 0.5, w);
            frond(0.7, 2.4, -1.5, 5, w, 0.05);
          });
        return;
      }
      s.tube([[0, 0, 0], [0.1, h * 0.75, 0]], 0.45, "#7c5b45", 5, 0.32);
      if (c.tree === "cypress") s.stack(0, 0, round(1.9, 8), [[1, 0.4], [4, 1], [9, 0.82], [15, 0.02]], rand() < 0.5 ? deep : light, { soft: true });
      else if (c.tree === "fir")
        for (let k = 0; k < 3; k++) s.stack(0, 0, round(3.4 - k * 0.8, 8), [[2 + k * 2.9, 1], [2.5 + k * 2.9, 0.96], [6.4 + k * 2.9, 0.06]], k % 2 ? "#4d8a68" : "#3f7a5e", { smooth: true });
      else
        for (let k = 0; k < 4; k++) {
          const a = k * 2.3 + rand(), out = k ? 1.75 : 0;
          s.ball(Math.sin(a) * out, h + (k ? 0.1 + rand() * 0.8 : 1.9), Math.cos(a) * out, 2.4 + rand() * 0.6, k % 2 ? deep : light, 2.1 + rand() * 0.5, 8);
        }
    });
  };
  for (let i = 0; i < 40; i++) {
    const t = (i / 39 - 0.5) * 1.3 + (rand() - 0.5) * 0.03;
    // Leave the landmark's middle open.
    if (Math.abs(t) < 0.11) continue;
    const r = 152 + (i % 3) * 5 + rand() * 3;
    tree(Math.sin(t) * r, -Math.cos(t) * r, 0.95 + rand() * 0.4);
  }
}

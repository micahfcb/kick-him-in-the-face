import * as T from "three";
import type { Mood } from "./mood.ts";

type Land = "peaks" | "hills" | "dunes" | "sea" | "blocks";
const LANDS: Land[] = [
  "blocks", "hills", "blocks", "peaks", "sea", "peaks", "hills", "hills", "peaks", "peaks", "sea", "hills",
  "hills", "dunes", "peaks", "peaks", "peaks", "hills", "peaks", "sea", "blocks", "sea", "peaks", "blocks",
];

/** Two pale silhouettes on the horizon, one behind the other: mountains,
 * hills, dunes, a coast or a far skyline. They end the view like a backdrop. */
export function horizonLine(city: number, mood: Mood) {
  const land = LANDS[city % LANDS.length]!;
  const position: number[] = [], color: number[] = [], index: number[] = [];
  const { fog, sky, sun } = mood;
  const deep = new T.Color(), foot = new T.Color(), top = new T.Color();
  const hash = (i: number, k: number) => {
    const v = Math.sin(i * 127.1 + k * 311.7 + city * 17.3) * 43758.5453;
    return v - Math.floor(v);
  };
  /** Smooth noise around the circle. */
  const wave = (a: number, n: number, k: number) => {
    const u = (a / (Math.PI * 2)) * n, i = Math.floor(u), f = u - i, s = f * f * (3 - 2 * f);
    return hash(i % n, k) * (1 - s) + hash((i + 1) % n, k) * s;
  };
  const sharp = (a: number, n: number, k: number) => {
    const u = (a / (Math.PI * 2)) * n, i = Math.floor(u), f = u - i;
    return hash(i % n, k) * (1 - f) + hash((i + 1) % n, k) * f;
  };
  const height = (a: number, layer: number) => {
    const near = layer === 1;
    switch (land) {
      case "peaks":
        return near ? 5 + 13 * wave(a, 31, 2) + 3 * sharp(a, 90, 3) : 10 + 38 * sharp(a, 33, 1) * (0.4 + 0.6 * wave(a, 9, 4)) + 6 * sharp(a, 120, 5);
      case "hills":
        return near ? 3 + 13 * wave(a, 27, 2) + wave(a, 80, 3) * 2 : 7 + 22 * wave(a, 19, 1) ** 1.4 + 3 * wave(a, 70, 6);
      case "dunes":
        return near ? 3 + 10 * wave(a, 26, 2) : 6 + 16 * wave(a, 15, 1);
      case "sea":
        return near ? 5.5 + 6 * Math.max(0, wave(a, 13, 2) - 0.45) * 2 : 6.5 + 22 * Math.max(0, wave(a, 9, 1) - 0.42);
      default: {
        const i = Math.floor((a / (Math.PI * 2)) * (near ? 128 : 96));
        const h = hash(i, near ? 2 : 1);
        return (near ? 9 : 14) + (near ? 13 : 24) * h * h + 5 * wave(a, 7, 4);
      }
    }
  };
  const count = 256, radius = 318;
  for (let layer = 0; layer < 2; layer++) {
    // Cool blue over the city's haze; warmer where the sun stands.
    deep.copy(sky.middle).lerp(sky.zenith, layer ? 0.5 : 0.2);
    const first = position.length / 3;
    for (let i = 0; i <= count; i++) {
      const a = (i / count) * Math.PI * 2, step = land === "blocks";
      const x = Math.sin(a), z = -Math.cos(a);
      const toward = Math.max(0, x * sun.x + z * sun.z) ** 4;
      foot.copy(fog.color).lerp(fog.sunward, toward);
      top.copy(foot).lerp(deep, (layer ? 0.42 : 0.26) * (1 - toward * 0.5));
      const put = (h: number) => {
        position.push(x * radius, -24, z * radius, x * radius, h, z * radius);
        color.push(...foot.toArray(), ...top.toArray());
      };
      put(height(step ? Math.max(0, a - 1e-4) : a % (Math.PI * 2), layer));
      // Blocks need an upright edge between two heights.
      put(height((a + 1e-4) % (Math.PI * 2), layer));
    }
    for (let i = 0; i < count; i++) {
      const k = first + i * 4 + 2;
      index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

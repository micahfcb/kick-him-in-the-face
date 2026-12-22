import * as T from "three";

const WIDE = 384,
  TALL = 192,
  ACROSS = 2,
  DOWN = 2;
/** Different clouds on the sheet. */
export const CLOUDS = ACROSS * DOWN;

/** Cumulus clouds, painted once from piles of balls. Red and green hold the
 * direction a point faces, blue its thickness, alpha the shape. The shader
 * adds the light, so one sheet serves every sun and every weather. */
export function cloudSheet() {
  const width = WIDE * ACROSS,
    height = TALL * DOWN;
  const data = new Uint8Array(width * height * 4);
  let seed = 31337;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const high = new Float32Array(WIDE * TALL),
    faceX = new Float32Array(WIDE * TALL),
    faceY = new Float32Array(WIDE * TALL),
    solid = new Float32Array(WIDE * TALL);
  for (let tile = 0; tile < CLOUDS; tile++) {
    high.fill(-1);
    const balls: [number, number, number, number][] = [];
    const base = TALL * 0.2;
    // Big domes first, then smaller ones that sit on their upper edge.
    const domes = 5 + (tile % 3);
    for (let i = 0; i < domes; i++) {
      const u = (i + 0.5) / domes, hump = Math.sin(u * Math.PI);
      const r = TALL * (0.13 + 0.17 * hump * (0.7 + 0.5 * rand()));
      balls.push([WIDE * (0.16 + 0.68 * u), base + r * (0.55 + 0.75 * hump * rand()), 0, r]);
    }
    for (let level = 0, from = 0; level < 2; level++) {
      const to = balls.length;
      for (; from < to; from++) {
        const [x, y, z, r] = balls[from]!;
        for (let k = 0; k < (level ? 3 : 7); k++) {
          const a = -0.25 + rand() * (Math.PI + 0.5), out = r * (0.62 + rand() * 0.3), small = r * (0.36 + rand() * 0.24);
          balls.push([x + Math.cos(a) * out, y + Math.sin(a) * out * 0.92, z + r * (0.2 + rand() * 0.45), small]);
        }
      }
    }
    for (const [bx, by, bz, r] of balls) {
      const x0 = Math.max(0, Math.ceil(bx - r)), x1 = Math.min(WIDE - 1, Math.floor(bx + r));
      const y0 = Math.max(0, Math.ceil(by - r)), y1 = Math.min(TALL - 1, Math.floor(by + r));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const dx = (x - bx) / r, dy = (y - by) / r, d = dx * dx + dy * dy;
          if (d >= 1) continue;
          const z = 200 + bz + Math.sqrt(1 - d) * r, p = y * WIDE + x;
          if (z <= high[p]!) continue;
          high[p] = z;
          // Lean the small balls toward the shape of the whole cloud.
          faceX[p] = dx * 0.72 + ((x / WIDE - 0.5) * 2) * 0.28;
          faceY[p] = dy * 0.78 + (y / TALL - 0.42) * 0.55;
        }
    }
    // Two soft passes turn the hard seams between balls into brush strokes.
    for (const face of [faceX, faceY]) soften(face, high);
    const left = (tile % ACROSS) * WIDE, top = Math.floor(tile / ACROSS) * TALL;
    // The underside is flat, with a soft edge.
    for (let y = 0, p = 0; y < TALL; y++)
      for (let x = 0; x < WIDE; x++, p++)
        solid[p] = high[p]! < 0 || y <= base - 7 ? 0 : y >= base + 6 ? 1
          : T.MathUtils.smoothstep(y, base - 7, base + 3 + 3 * Math.sin(x * 0.05 + tile));
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= WIDE || y >= TALL ? 0 : solid[y * WIDE + x]!);
    for (let y = 0; y < TALL; y++)
      for (let x = 0; x < WIDE; x++) {
        const p = y * WIDE + x;
        const a = (solid[p]! * 2 + at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 6;
        const thick = a && (at(x + 9, y) + at(x - 9, y) + at(x, y + 9) + at(x + 6, y + 6) + at(x - 6, y + 6)) / 5;
        // Outside the shape keep a neutral direction, so that filtering is clean.
        const inside = high[p]! >= 0;
        const to = ((y + top) * width + x + left) * 4;
        data[to] = (inside ? faceX[p]! : 0) * 127 + 128;
        data[to + 1] = (inside ? faceY[p]! : 0.5) * 127 + 128;
        data[to + 2] = thick * 255;
        data[to + 3] = a * 255;
      }
  }
  const map = new T.DataTexture(data, width, height);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Average each row, then each column, over a few points inside the shape. */
function soften(face: Float32Array, high: Float32Array, reach = 3) {
  const line = new Float32Array(Math.max(WIDE, TALL));
  for (const [outer, inner, across, along] of [[TALL, WIDE, WIDE, 1], [WIDE, TALL, 1, WIDE]] as const)
    for (let i = 0; i < outer; i++) {
      // The window slides: one point enters and one leaves at each step.
      let sum = 0, n = 0;
      for (let j = -reach; j < inner; j++) {
        const enter = i * across + (j + reach) * along, leave = i * across + (j - reach - 1) * along;
        if (j + reach < inner && high[enter]! >= 0) {
          sum += face[enter]!;
          n++;
        }
        if (j > reach && high[leave]! >= 0) {
          sum -= face[leave]!;
          n--;
        }
        if (j >= 0) line[j] = n ? sum / n : 0;
      }
      for (let j = 0; j < inner; j++) face[i * across + j * along] = line[j]!;
    }
}

/** Corners of a cloud on the sheet: left, bottom, right, top. */
export function cloudTile(index: number, flip: boolean): [number, number, number, number] {
  const x = index % ACROSS, y = Math.floor(index / ACROSS) % DOWN;
  const inset = 1.5 / (WIDE * ACROSS), edge = 1.5 / (TALL * DOWN);
  const a = x / ACROSS + inset, b = (x + 1) / ACROSS - inset;
  return [flip ? b : a, y / DOWN + edge, flip ? a : b, (y + 1) / DOWN - edge];
}

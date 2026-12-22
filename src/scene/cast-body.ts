import * as T from "three";

/** The one sculpted footballer. Everybody shares these vertices; a palette, a
 * printed kit and a hair style make the sixteen characters. */

/** Paint numbers in the vertices. Each athlete fills in the colors. */
export const PAINTS = [
  "skin", "hair", "shirt", "accent", "shorts", "sock", "boot", "white", "ink",
] as const;
export type Paint = (typeof PAINTS)[number];
export const HAIR_STYLES = [
  "swept", "crop", "afro", "ponytail", "spikes", "puffs", "flattop", "bob",
] as const;

/** Heights and lengths of the standing skeleton. */
export const LIMBS = {
  hipX: 0.1, hipY: 0.955, thigh: 0.44, shin: 0.43, ankle: 0.092,
  shoulderX: 0.222, shoulderY: 1.55, upperArm: 0.31, foreArm: 0.29,
} as const;

/** Areas of the printed kit, in a 1024 x 512 picture: x, y, width, height. */
export const PRINT = {
  torso: [0, 0, 760, 404],
  sleeve: [768, 0, 256, 128],
  shorts: [768, 128, 256, 128],
  sock: [768, 256, 256, 128],
  boot: [768, 384, 256, 128],
} as const;

type Place = {
  x: number; y: number; z: number;
  paint: Paint; shade: number;
  /** Place on the printed kit; u < 0 means plain paint. */
  u: number; v: number;
  /** Place in the eye (part 1) or mouth (part 2) picture. */
  fu: number; fv: number; part: number;
  bone: number; other: number; blend: number;
};
/** The two triangle lists of a hair style, in the shared index. */
type Range = { start: number; count: number };
type Sculpt = {
  geometry: T.BufferGeometry;
  bones(): T.Bone[];
  /** Per hair style: every triangle, and a third of them for far figures. */
  fine: Range[];
  coarse: Range[];
};

const { sin, cos, PI, abs, sign, max, min } = Math;
const step = T.MathUtils.smoothstep;
const lerp = T.MathUtils.lerp;

/** Smooth curve through rows of numbers, t from 0 to 1. */
function spline(keys: number[][], t: number) {
  const n = keys.length - 1,
    i = min(n - 1, Math.floor(t * n)),
    f = t * n - i;
  const at = (k: number) => keys[max(0, min(n, k))]!;
  const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
  return b.map((q, k) => {
    const p = a[k] ?? 0, r = c[k] ?? 0, s = d[k] ?? 0;
    return 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f +
      (3 * q - p - 3 * r + s) * f * f * f);
  });
}
/** Softens a circle toward a box when e < 1. */
const boxy = (v: number, e: number) => sign(v) * abs(v) ** e;

const SKELETON: [name: string, parent: number, x: number, y: number, z: number, roll?: number][] = [
  ["Root", -1, 0, 0, 0],
  ["Pelvis", 0, 0, 0.98, 0],
  ["Waist", 1, 0, 0.12, 0],
  ["Chest", 2, 0, 0.16, 0],
  ["Neck", 3, 0, 0.42, 0.004],
  ["Head", 4, 0, 0.075, -0.004],
  ["Hair", 5, 0, 0.25, 0.08],
  ["Hem", 1, 0, 0.05, 0],
];
const [, PELVIS, WAIST, CHEST, NECK, HEAD, HAIR, HEM] = SKELETON.map((_, i) => i) as number[];
const FIRST_LIMB = SKELETON.length;
/** The head is drawn a little larger than life, for readable faces. */
const HEAD_SIZE = 1.15;
/** Arms are sculpted half raised, so both hanging and lifted arms look right. */
const ARM_ROLL = 0.72, LEG_ROLL = 0.05;
for (const s of [-1, 1]) {
  const first = SKELETON.length;
  SKELETON.push(
    ["Shoulder", CHEST!, s * LIMBS.shoulderX, LIMBS.shoulderY - 1.26, 0, s * ARM_ROLL],
    ["Elbow", first, 0, -LIMBS.upperArm, 0],
    ["Hand", first + 1, 0, -LIMBS.foreArm, 0],
    ["Hip", PELVIS!, s * LIMBS.hipX, LIMBS.hipY - 0.98, 0, s * LEG_ROLL],
    ["Knee", first + 3, 0, -LIMBS.thigh, 0],
    ["Ankle", first + 4, 0, -LIMBS.shin, 0],
  );
}

function skeleton() {
  const bones: T.Bone[] = [];
  for (const [name, parent, x, y, z, roll = 0] of SKELETON) {
    const bone = new T.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    bone.rotation.z = roll;
    bones[parent]?.add(bone);
    bones.push(bone);
  }
  bones[0]!.updateMatrixWorld(true);
  return bones;
}

function sculpt(): Sculpt {
  const bind = skeleton();
  const pos: number[] = [], uv: number[] = [], look: number[] = [],
    paint: number[] = [], joints: number[] = [], weights: number[] = [];
  let fine: number[] = [], coarse: number[] = [];
  const spot = new T.Vector3();
  const blank = [6 / 1024, 6 / 512];
  const p: Place = {
    x: 0, y: 0, z: 0, paint: "skin", shade: 1, u: -1, v: 0,
    fu: 0, fv: 0, part: 0, bone: 0, other: 0, blend: 0,
  };
  type Sheet = {
    rows: number; cols: number; paint: Paint; bone: number;
    /** Bone whose straight, hanging space the points are given in. */
    frame?: number;
    /** Far figures use every second row and column, nothing, or only this. */
    far?: "half" | "none" | "only";
    print?: keyof typeof PRINT;
  };
  /** A closed tube of points. `t` runs along it and `s` around it. */
  function sheet(o: Sheet, at: (p: Place, t: number, s: number) => void) {
    const { rows, cols, far = "half" } = o;
    const first = pos.length / 3;
    const matrix = o.frame === undefined ? null : bind[o.frame]!.matrixWorld;
    let volume = 0;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        Object.assign(p, {
          x: 0, y: 0, z: 0, paint: o.paint, shade: 1, u: i / cols, v: j / rows,
          fu: 0, fv: 0, part: 0, bone: o.bone, other: 0, blend: 0,
        });
        at(p, j / rows, i / cols);
        spot.set(p.x, p.y, p.z);
        if (matrix) spot.applyMatrix4(matrix);
        if (p.bone === HEAD) spot.set(p.x * HEAD_SIZE, (p.y - 1.765) * HEAD_SIZE + 1.722, p.z * HEAD_SIZE);
        pos.push(spot.x, spot.y, spot.z);
        if (o.print) {
          const [x, y, w, h] = PRINT[o.print];
          uv.push((x + 3 + p.u * (w - 6)) / 1024, 1 - (y + h - 3 - p.v * (h - 6)) / 512);
        } else uv.push(blank[0]!, blank[1]!);
        look.push(p.fu, p.fv);
        paint.push(PAINTS.indexOf(p.paint), p.shade, p.part);
        joints.push(p.bone, p.other, 0, 0);
        weights.push(1 - p.blend, p.blend, 0, 0);
      }
    // Find out which way the sheet faces instead of asking every caller.
    const v = (k: number) => [pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!] as const;
    const middle = [0, 0, 0];
    const total = pos.length / 3 - first;
    for (let k = first; k < first + total; k++) v(k).forEach((q, n) => (middle[n]! += q / total));
    const cell = (j: number, i: number, dj: number, di: number) => {
      const a = first + j * (cols + 1) + i, b = a + di,
        c = a + dj * (cols + 1), d = c + di;
      return [a, b, c, b, d, c];
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const [a, b, c] = cell(j, i, 1, 1).map((k) =>
          v(k).map((q, n) => q - middle[n]!)) as [number[], number[], number[]];
        volume += a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) +
          a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
      }
    const fill = (out: number[], dj: number, di: number) => {
      for (let j = 0; j < rows; j += dj)
        for (let i = 0; i < cols; i += di) {
          const q = cell(j, i, min(dj, rows - j), min(di, cols - i));
          for (let k = 0; k < 6; k += 3) {
            const [a, b, c] = [q[k]!, q[k + 1]!, q[k + 2]!];
            // Skip the collapsed triangles at a closed end.
            const same = (m: number, n: number) =>
              abs(pos[m * 3]! - pos[n * 3]!) + abs(pos[m * 3 + 1]! - pos[n * 3 + 1]!) +
                abs(pos[m * 3 + 2]! - pos[n * 3 + 2]!) < 1e-5;
            if (same(a, b) || same(b, c) || same(a, c)) continue;
            if (volume > 0) out.push(a, b, c);
            else out.push(a, c, b);
          }
        }
    };
    if (far !== "only") fill(fine, 1, 1);
    if (far === "only") fill(coarse, 1, 1);
    else if (far === "half") fill(coarse, 2, 2);
  }
  /** A tube around the y axis from keys [y, half width, half depth, z, x]. */
  function tube(
    o: Sheet & { keys: number[][]; box?: number; from?: number; to?: number },
    shape?: (p: Place, a: number, t: number) => void,
  ) {
    const { keys, box = 1, from = 0, to = 1 } = o;
    sheet(o, (p, t, s) => {
      const [y, w, d, z = 0, x = 0] = spline(keys, lerp(from, to, t));
      // a = 0 is the back (+z); the seam runs down the front.
      const a = (s - 0.5) * 2 * PI;
      p.x = x + max(0, w!) * boxy(sin(a), box);
      p.y = y!;
      p.z = z + max(0, d!) * boxy(cos(a), box);
      shape?.(p, a, t);
    });
  }

  // ---- Shirt, collar and shorts ----
  tube({
    rows: 12, cols: 28, paint: "shirt", bone: WAIST!, print: "torso", box: 0.86,
    keys: [
      [0.878, 0.238, 0.182, 0.006], [0.93, 0.232, 0.176, 0.006],
      [1.02, 0.212, 0.158, 0.004], [1.12, 0.2, 0.146, 0],
      [1.24, 0.21, 0.152, -0.002], [1.36, 0.232, 0.165, -0.004],
      [1.46, 0.25, 0.168, -0.004], [1.54, 0.256, 0.155, 0],
      [1.605, 0.222, 0.132, 0.004], [1.65, 0.152, 0.113, 0.004],
      [1.685, 0.1, 0.094, 0.002],
    ],
  }, (p, a) => {
    p.v = (p.y - 0.878) / 0.807;
    // Cloth gathers above the belt and pulls from the arms.
    const gather = 1 - step(p.y, 0.9, 1.22);
    p.z += cos(a) * 0.006 * gather * sin(a * 5 + p.y * 9);
    p.x += sin(a) * 0.004 * gather * sin(a * 7 - p.y * 11);
    p.shade = 1 - 0.13 * abs(sin(a)) ** 8 * step(p.y, 1.25, 1.5);
    if (p.y < 1.14) {
      p.other = HEM!;
      p.blend = 1 - step(p.y, 0.93, 1.14);
    } else if (p.y < 1.4) {
      p.other = CHEST!;
      p.blend = step(p.y, 1.14, 1.36);
    } else {
      p.bone = CHEST!;
      const side = p.x < 0 ? 0 : 1;
      p.other = FIRST_LIMB + side * 6;
      p.blend = 0.5 * step(abs(p.x), 0.15, 0.26) * step(p.y, 1.44, 1.56);
    }
  });
  tube({
    rows: 3, cols: 24, paint: "accent", bone: CHEST!, far: "half",
    keys: [[1.642, 0.163, 0.124, 0.004], [1.668, 0.142, 0.121, 0.003], [1.712, 0.106, 0.11, 0], [1.708, 0.082, 0.084, 0]],
  }, (p, a) => {
    // The collar opens in a soft V at the throat.
    p.y -= 0.05 * max(0, -cos(a)) ** 5;
    p.z -= 0.012 * max(0, -cos(a)) ** 5;
    p.other = NECK!;
    p.blend = 0.25;
  });
  tube({
    rows: 4, cols: 20, paint: "shorts", bone: PELVIS!, far: "none", box: 0.9,
    keys: [[0.79, 0.03, 0.05, 0.01], [0.83, 0.13, 0.11, 0.012], [0.9, 0.19, 0.142, 0.01], [0.98, 0.186, 0.138, 0.006], [1.04, 0.17, 0.12, 0]],
  });

  // ---- Neck and head ----
  tube({
    rows: 4, cols: 14, paint: "skin", bone: NECK!,
    keys: [[1.6, 0.1, 0.092, 0.008], [1.67, 0.081, 0.081, 0.006], [1.72, 0.077, 0.078, 0.004], [1.79, 0.08, 0.086, 0.002]],
  }, (p) => {
    p.shade = 0.86;
    p.other = p.y < 1.7 ? CHEST! : HEAD!;
    p.blend = p.y < 1.7 ? 1 - step(p.y, 1.6, 1.7) : step(p.y, 1.72, 1.8);
  });
  const skull = [
    [1.772, 0, 0, -0.03], [1.776, 0.045, 0.055, -0.045], [1.797, 0.086, 0.099, -0.034],
    [1.84, 0.123, 0.139, -0.014], [1.885, 0.143, 0.157, -0.005],
    [1.94, 0.151, 0.164, 0], [2.0, 0.153, 0.168, 0.003], [2.06, 0.147, 0.164, 0.005],
    [2.12, 0.124, 0.139, 0.007], [2.164, 0.074, 0.083, 0.008], [2.18, 0, 0, 0.008],
  ];
  // Two sheets meet between the eyes and the mouth, one per picture.
  for (const part of [2, 1])
    sheet({ rows: part === 2 ? 8 : 10, cols: 28, paint: "skin", bone: HEAD! }, (p, t, s) => {
      const [y, w, d, z] = spline(skull, part === 2 ? t * 0.4 : 0.4 + t * 0.6) as [number, number, number, number];
      // The seam lies at the back. Columns are closer together on the face.
      const q = 2 * s - 1, a = PI * (0.6 * q + 0.4 * q * q * q);
      const front = max(0, cos(a));
      p.x = w * boxy(sin(a), 0.94);
      p.y = y;
      p.z = z - d * cos(a);
      const near = (y0: number, a0: number, ry: number, ra: number) =>
        Math.exp(-(((y - y0) / ry) ** 2) - (((abs(a) - a0) / ra) ** 2));
      // Button nose, full cheeks, soft eye sockets and a small chin.
      const nose = near(1.905, 0, 0.024, 0.15);
      p.z -= 0.04 * nose + 0.007 * near(1.95, 0, 0.04, 0.1);
      const swell = 0.008 * near(1.872, 0.72, 0.035, 0.32) - 0.007 * near(1.972, 0.42, 0.036, 0.2);
      p.x += sin(a) * swell;
      p.z -= cos(a) * swell + 0.009 * near(1.792, 0, 0.018, 0.4) * front;
      p.shade = 1 - 0.14 * (1 - step(y, 1.775, 1.805));
      p.part = part;
      p.fu = part === 1 ? 0.5 + a / 2.3 : 0.5 + a / 1.24;
      p.fu = max(0.004, min(0.996, p.fu));
      p.fv = part === 1 ? (y - 1.885) / 0.19 : (y - 1.787) / 0.098;
      p.fv = max(0.004, min(0.996, p.fv));
    });
  for (const s of [-1, 1])
    sheet({ rows: 4, cols: 8, paint: "skin", bone: HEAD!, far: "none" }, (p, t, u) => {
      const b = PI * t, a = 2 * PI * u;
      p.x = s * (0.151 + 0.02 * cos(b)) + s * 0.006 * sin(b) * cos(a);
      p.y = 1.945 + 0.043 * sin(b) * sin(a);
      p.z = 0.022 + 0.027 * sin(b) * cos(a);
      p.shade = 0.8 + 0.2 * sin(b);
    });

  // ---- Arms and legs ----
  for (const [side, s] of [-1, 1].entries()) {
    const arm = FIRST_LIMB + side * 6, elbow = arm + 1, hand = arm + 2,
      leg = arm + 3, knee = arm + 4, foot = arm + 5;
    tube({
      rows: 8, cols: 14, paint: "shirt", bone: arm, frame: arm, print: "sleeve",
      keys: [
        [-0.208, 0.083, 0.088], [-0.2, 0.087, 0.093], [-0.13, 0.086, 0.093],
        [-0.05, 0.088, 0.1], [0.0, 0.086, 0.106, 0.002], [0.035, 0.07, 0.095, 0.002],
        [0.058, 0.04, 0.06, 0.002], [0.066, 0, 0, 0.002],
      ],
    }, (p, a) => {
      p.v = (p.y + 0.208) / 0.274;
      // The outside of the sleeve is the middle of its picture on both arms.
      p.u = ((a * s) / (2 * PI) + 1.25) % 1;
      if (abs(sin(a) + s) < 0.001) p.u = a * s > 0 ? 1 : 0;
      const inner = step(-s * p.x, -0.02, 0.07);
      p.other = CHEST!;
      p.blend = step(p.y, -0.1, 0.07) * (0.25 + 0.5 * inner);
      p.shade = 1 - 0.1 * inner;
    });
    tube({
      rows: 10, cols: 10, paint: "skin", bone: arm, frame: arm,
      keys: [
        [-0.612, 0.031, 0.038], [-0.575, 0.032, 0.037], [-0.52, 0.044, 0.046],
        [-0.44, 0.058, 0.059, 0.003], [-0.37, 0.056, 0.058, 0.004], [-0.31, 0.047, 0.051, 0.005],
        [-0.25, 0.052, 0.056, 0], [-0.18, 0.061, 0.066, -0.002], [-0.1, 0.059, 0.066],
      ],
    }, (p) => {
      p.x += s * 0.006 * step(p.y, -0.5, -0.4) * (1 - step(p.y, -0.4, -0.3));
      p.other = elbow;
      p.blend = 1 - step(p.y, -0.37, -0.25);
      if (p.y < -0.54) {
        p.bone = elbow;
        p.other = hand;
        p.blend = 1 - step(p.y, -0.62, -0.56);
      }
      p.shade = 1 - 0.18 * step(p.y, -0.225, -0.19);
    });
    if (s === 1)
      tube({
        rows: 2, cols: 10, paint: "accent", bone: elbow, frame: arm, far: "half",
        keys: [[-0.578, 0.036, 0.041], [-0.55, 0.045, 0.049], [-0.522, 0.044, 0.046]],
      });
    // Palms face the thighs and thumbs point forward.
    tube({
      rows: 4, cols: 8, paint: "skin", bone: hand, frame: hand, far: "none", box: 0.8,
      keys: [[-0.118, 0.008, 0.024], [-0.108, 0.021, 0.047], [-0.07, 0.026, 0.051], [-0.03, 0.026, 0.046], [0.012, 0.026, 0.034]],
    });
    const finger = (from: number[], to: number[], r: number, curl: number) =>
      sheet({ rows: 4, cols: 6, paint: "skin", bone: hand, frame: hand, far: "none" }, (p, t, u) => {
        const a = 2 * PI * u, w = r * [0.9, 1, 1, 0.86, 0][Math.round(t * 4)]!,
          k = min(1, t * 1.12);
        p.x = s * (lerp(from[0]!, to[0]!, k) - curl * k * k) + w * cos(a);
        p.y = lerp(from[1]!, to[1]!, k) + curl * 0.35 * k * k;
        p.z = lerp(from[2]!, to[2]!, k) + w * sin(a);
      });
    for (let f = 0; f < 4; f++) {
      const z = -0.036 + f * 0.024;
      finger([0, -0.095, z], [-0.006, -0.19 + abs(f - 1.2) * 0.011, z * 1.12], 0.0142, 0.03);
    }
    finger([-0.004, -0.03, -0.036], [-0.018, -0.1, -0.084], 0.0158, 0.014);
    tube({
      rows: 3, cols: 5, paint: "skin", bone: hand, frame: hand, far: "only",
      keys: [[-0.185, 0.012, 0.024, 0, -s * 0.028], [-0.12, 0.026, 0.052, -0.004, -s * 0.008], [-0.05, 0.026, 0.056, -0.012], [0.012, 0.026, 0.034]],
    });

    tube({
      rows: 6, cols: 18, paint: "shorts", bone: leg, frame: leg, print: "shorts",
      keys: [
        [-0.288, 0.121, 0.13, 0.002], [-0.28, 0.125, 0.134, 0.002], [-0.2, 0.121, 0.135, 0.004],
        [-0.12, 0.112, 0.132, 0.008], [-0.04, 0.094, 0.122, 0.01], [0.04, 0.066, 0.1, 0.008],
      ],
    }, (p, a) => {
      p.v = (p.y + 0.288) / 0.348;
      p.u = ((a * s) / (2 * PI) + 1.25) % 1;
      if (abs(sin(a) + s) < 0.001) p.u = a * s > 0 ? 1 : 0;
      const loose = 1 - step(p.y, -0.29, -0.1);
      p.z += 0.007 * loose * cos(a * 4 + 1);
      p.x += s * 0.006 + 0.006 * loose * sin(a * 5);
      p.other = PELVIS!;
      p.blend = step(p.y, -0.1, 0.06);
      p.shade = 1 - 0.1 * step(-s * sin(a), 0.4, 1);
    });
    tube({
      rows: 8, cols: 12, paint: "skin", bone: leg, frame: leg,
      keys: [
        [-0.56, 0.055, 0.06, 0.006], [-0.51, 0.058, 0.061, 0.002], [-0.46, 0.06, 0.067, -0.004],
        [-0.42, 0.063, 0.071, -0.005], [-0.35, 0.071, 0.078, 0], [-0.28, 0.083, 0.092, 0.002], [-0.2, 0.093, 0.104, 0.004],
      ],
    }, (p, a) => {
      p.z -= 0.007 * max(0, -cos(a)) ** 3 * Math.exp(-(((p.y + 0.44) / 0.035) ** 2));
      p.other = knee;
      p.blend = 1 - step(p.y, -0.515, -0.375);
      p.shade = 1 - 0.2 * step(p.y, -0.33, -0.26);
    });
    tube({
      rows: 8, cols: 14, paint: "sock", bone: knee, frame: leg, print: "sock",
      keys: [
        [-0.88, 0.05, 0.057, 0.002], [-0.81, 0.045, 0.051, 0.005], [-0.74, 0.056, 0.064, 0.014],
        [-0.66, 0.071, 0.08, 0.022], [-0.6, 0.073, 0.079, 0.018], [-0.56, 0.068, 0.072, 0.009], [-0.535, 0.064, 0.068, 0.004],
      ],
    }, (p, a) => {
      // A flat shin guard in front, a full calf behind.
      p.z += 0.01 * max(0, -cos(a)) ** 2 * Math.exp(-(((p.y + 0.68) / 0.09) ** 2));
      p.v = (p.y + 0.88) / 0.345;
      p.other = foot;
      p.blend = 1 - step(p.y, -0.885, -0.81);
    });
    tube({
      rows: 3, cols: 14, paint: "accent", bone: knee, frame: leg,
      keys: [[-0.602, 0.074, 0.08, 0.018], [-0.588, 0.081, 0.088, 0.016], [-0.545, 0.074, 0.079, 0.007], [-0.525, 0.062, 0.066, 0.003]],
    });
    // The boot is a loft from heel to toe with a separate sole and studs.
    const last = [
      [0.092, 0, 0.0, -0.05], [0.084, 0.032, 0.026, -0.064], [0.05, 0.053, 0.05, -0.07],
      [0.0, 0.056, 0.046, -0.07], [-0.05, 0.06, 0.014, -0.07], [-0.105, 0.069, -0.006, -0.07],
      [-0.165, 0.073, -0.019, -0.07], [-0.212, 0.062, -0.028, -0.069], [-0.24, 0.036, -0.04, -0.066], [-0.248, 0, -0.054, -0.056],
    ];
    sheet({ rows: 9, cols: 12, paint: "boot", bone: foot, frame: foot, print: "boot" }, (p, t, u) => {
      const [z, w, top, low] = spline(last, t) as [number, number, number, number];
      const a = (u - 0.5) * 2 * PI;
      p.x = max(0, w) * boxy(sin(a), 0.86) - s * 0.012 * step(-z, 0.05, 0.22);
      p.y = (top + low) / 2 + ((top - low) / 2) * boxy(cos(a), 0.9);
      p.z = z;
      p.u = 0.5 + ((u - 0.5) * s);
      p.other = knee;
      p.blend = 0.35 * step(p.y, 0.02, 0.05);
    });
    const outline = (p: Place, a: number, r: number) => {
      const z = -0.078 + 0.168 * boxy(cos(a), 0.86) * r;
      p.x = 0.069 * r * boxy(sin(a), 0.8) * (0.9 + 0.17 * step(-z, 0, 0.17)) - s * 0.012 * step(-z, 0.05, 0.22);
      p.z = z;
    };
    sheet({ rows: 3, cols: 14, paint: "white", bone: foot, frame: foot }, (p, t, u) => {
      const k = Math.round(t * 3);
      outline(p, 2 * PI * u, [0, 0.97, 1.05, 1.0][k]!);
      p.y = [-0.08, -0.08, -0.07, -0.053][k]!;
    });
    for (const [x, z] of [[-0.036, 0.04], [0.036, 0.04], [-0.042, -0.12], [0.042, -0.12], [0, -0.195]] as const)
      sheet({ rows: 2, cols: 5, paint: "accent", bone: foot, frame: foot, far: "none" }, (p, t, u) => {
        const r = [0, 0.011, 0.016][Math.round(t * 2)]!;
        p.x = x + r * cos(2 * PI * u) - s * 0.012 * step(-z, 0.05, 0.22);
        p.z = z + r * sin(2 * PI * u);
        p.y = [-0.092, -0.092, -0.078][Math.round(t * 2)]!;
      });
  }

  // ---- Hair: a cap that follows the skull, and thick painted locks ----
  const body = { fine, coarse };
  const scalp = (p: Place | number[], angle: number, height: number, out: number) => {
    // Turn 0 is the face. Heights beyond a quarter turn continue over the crown.
    const c = cos(height);
    const x = sin(angle) * c * (0.156 + out), y = 1.99 + sin(height) * (0.196 + out),
      z = 0.004 - cos(angle) * c * (0.171 + out);
    if (Array.isArray(p)) p.push(x, y, z);
    else Object.assign(p, { x, y, z });
    return p;
  };
  const hairline = (angle: number, forehead = 0.6, nape = -0.72) => {
    const c = cos(angle);
    // A sideburn in front of each ear, and an arch over the ear itself.
    const burn = Math.exp(-(((c - 0.3) / 0.17) ** 2)), arch = Math.exp(-(((c + 0.12) / 0.2) ** 2));
    return lerp(nape, forehead, step(c, -0.75, 0.62)) - 0.34 * burn + 0.12 * arch;
  };
  function cap(
    thick: (angle: number, height: number, t: number) => number,
    o: { forehead?: number; nape?: number; loose?: number; rows?: number } = {},
  ) {
    const { rows = 8 } = o;
    sheet({ rows, cols: 24, paint: "hair", bone: HEAD! }, (p, t, s) => {
      const angle = (s - 0.5) * 2 * PI + PI;
      const low = hairline(angle, o.forehead, o.nape);
      const k = max(0, (t * rows - 1) / (rows - 1));
      const height = lerp(low, PI / 2, k);
      scalp(p, angle, height, t === 0 ? -0.012 : thick(angle, height, k));
      p.shade = 0.84 + 0.16 * k;
      if (o.loose) {
        p.other = HAIR!;
        p.blend = o.loose * (1 - step(p.y, 1.86, 2.02)) * step(p.z, -0.02, 0.1);
      }
    });
  }
  /** A tapered lock of hair along a curve between three points. */
  function lock(a: number[], b: number[], c: number[], r: number, o: { flat?: number; loose?: number; shade?: number; paint?: Paint } = {}) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), C = new T.Vector3(...c);
    const curve = new T.QuadraticBezierCurve3(A, B, C);
    const heart = new T.Vector3(0, 1.97, 0);
    sheet({ rows: 5, cols: 6, paint: o.paint ?? "hair", bone: HEAD! }, (p, t, s) => {
      const at = curve.getPoint(t), along = curve.getTangent(t);
      const outward = at.clone().sub(heart);
      const across = outward.clone().cross(along).normalize();
      outward.crossVectors(along, across).normalize();
      const w = r * [0.62, 1, 1.02, 0.84, 0.5, 0][Math.round(t * 5)]!, turn = 2 * PI * s;
      at.addScaledVector(across, w * cos(turn)).addScaledVector(outward, w * (o.flat ?? 0.62) * sin(turn));
      Object.assign(p, { x: at.x, y: at.y, z: at.z });
      p.shade = (o.shade ?? 1) * (0.9 + 0.14 * t);
      p.other = HAIR!;
      p.blend = (o.loose ?? 0.45) * t * t;
    });
  }
  const on = (angle: number, height: number, out: number) => scalp([], angle, height, out) as number[];
  const sweep = (a: number[], b: number[], c: number[], r: number, o = {}) =>
    lock(on(a[0]!, a[1]!, a[2]!), on(b[0]!, b[1]!, b[2]!), on(c[0]!, c[1]!, c[2]!), r, o);
  const ball = (x: number, y: number, z: number, r: number, loose: number, bump = 0) =>
    sheet({ rows: 6, cols: 10, paint: "hair", bone: HEAD! }, (p, t, s) => {
      const b = PI * t, a = 2 * PI * s, k = r * (1 + bump * sin(5 * a) * sin(4 * b));
      p.x = x + k * sin(b) * cos(a);
      p.y = y + k * cos(b);
      p.z = z + k * sin(b) * sin(a);
      p.other = HAIR!;
      p.blend = loose;
      p.shade = 0.9 + 0.1 * cos(b);
    });

  const styles: Record<(typeof HAIR_STYLES)[number], () => void> = {
    // Number 7: short sides and big locks swept back over the crown.
    swept() {
      cap((a, h, k) => 0.014 + 0.02 * step(k, 0.1, 0.7) + 0.012 * max(0, cos(a)) * k);
      for (const [i, x] of [-0.62, -0.3, 0.02, 0.34, 0.66].entries())
        sweep([x, 0.62, 0.012], [x * 0.85 + 0.1, 1.25, 0.1 - abs(i - 2) * 0.012], [x * 0.7 + 0.35, 2.12 + (i % 2) * 0.12, 0.062], 0.056 - abs(i - 2) * 0.004);
      for (const [i, x] of [-0.86, -0.42, 0.04, 0.5, 0.92].entries())
        sweep([PI + x * 0.8, 1.15, 0.022], [PI + x, 0.62, 0.07], [PI + x * 1.02 + 0.1, 0.02 - (i % 2) * 0.12, 0.052], 0.05);
      for (const x of [-0.6, -0.2, 0.22, 0.62])
        sweep([PI + x, 0.4, 0.008], [PI + x, 0.0, 0.034], [PI + x * 0.9 + 0.05, -0.62, 0.026], 0.042, { shade: 0.9 });
    },
    crop: () => cap((a, h, k) => 0.009 + 0.016 * step(k, 0.15, 0.6) + 0.004 * sin(a * 9) * k * (1 - k)),
    afro() {
      cap((a, h, k) => 0.03 + 0.088 * step(k, 0, 0.32) + 0.007 * sin(a * 6 + k * 9) * (1 - k), { nape: -0.5, forehead: 0.52, rows: 10 });
    },
    ponytail() {
      cap((a, h, k) => 0.013 + 0.012 * k - 0.006 * Math.exp(-((sin(a) / 0.16) ** 2)) * k, { nape: -0.55 });
      sweep([0.5, 0.62, 0.0], [0.95, 0.66, 0.05], [1.38, 0.16, 0.02], 0.038, { loose: 0 });
      sweep([-0.3, 0.68, 0.0], [-0.9, 0.7, 0.05], [-1.38, 0.16, 0.02], 0.038, { loose: 0 });
      ball(0, 2.115, 0.172, 0.036, 0.1);
      lock([0, 2.115, 0.175], [0.01, 2.11, 0.34], [0.035, 1.76, 0.3], 0.07, { flat: 0.85, loose: 1 });
      lock([0, 2.1, 0.175], [-0.045, 2.05, 0.31], [-0.05, 1.82, 0.27], 0.055, { flat: 0.9, loose: 1, shade: 0.9 });
    },
    spikes() {
      cap((a, h, k) => 0.012 + 0.018 * k);
      for (let i = 0; i < 11; i++) {
        const ring = i < 6 ? 0 : i < 10 ? 1 : 2, n = [6, 4, 1][ring]!, a = ((i - [0, 6, 10][ring]!) / n) * 2 * PI + ring * 0.5 + 0.3;
        const h = [0.72, 1.12, 1.5][ring]!;
        sweep([a, h, 0.0], [a, h + 0.08, 0.07], [a + 0.16, h + 0.26, 0.135], 0.05, { flat: 0.85, loose: 0.3 });
      }
    },
    puffs() {
      cap((a, h, k) => 0.012 + 0.01 * k - 0.007 * Math.exp(-((sin(a) / 0.12) ** 2)));
      for (const s of [-1, 1]) ball(s * 0.142, 2.14, 0.062, 0.092, 0.35, 0.05);
    },
    flattop() {
      cap((a, h, k) => {
        const up = sin(h);
        const flat = up > 0.3 ? 0.268 / max(0.2, up) - 0.196 : 0;
        return 0.012 + max(0, min(0.1, flat)) * step(k, 0.18, 0.42);
      }, { rows: 10 });
    },
    bob() {
      cap((a, h, k) => 0.02 + 0.026 * step(k, 0.05, 0.5) + 0.024 * (1 - k) * step(-cos(a), -0.4, 0.4), { nape: -0.92, forehead: 0.5, loose: 0.8 });
      for (const x of [-0.5, -0.17, 0.17, 0.5])
        sweep([x * 1.1, 1.05, 0.012], [x * 1.25, 0.78, 0.06], [x * 1.25 + 0.05, 0.3, 0.026], 0.044, { loose: 0.1 });
    },
  };
  const index: number[] = [], ranges = { fine: [] as Range[], coarse: [] as Range[] };
  for (const name of HAIR_STYLES) {
    fine = [];
    coarse = [];
    styles[name]();
    for (const [key, base, own] of [["fine", body.fine, fine], ["coarse", body.coarse, coarse]] as const) {
      ranges[key].push({ start: index.length, count: base.length + own.length });
      for (const k of base) index.push(k);
      for (const k of own) index.push(k);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("look", new T.Float32BufferAttribute(look, 2));
  geometry.setAttribute("paint", new T.Float32BufferAttribute(paint, 3));
  geometry.setAttribute("skinIndex", new T.Uint8BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  geometry.setAttribute("normal", smoothNormals(pos, paint, index, ranges.fine));
  geometry.setIndex(index);
  geometry.setDrawRange(0, ranges.fine[0]!.count);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 1.12, 0), 1.9);
  return { geometry, bones: skeleton, ...ranges };
}

/** Light both sides of a texture seam or a color border alike. */
function smoothNormals(pos: number[], parts: number[], index: number[], ranges: Range[]) {
  const sums = new Map<string, T.Vector3>(), keys: string[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const key = `${Math.round(pos[i]! * 5e3)},${Math.round(pos[i + 1]! * 5e3)},${Math.round(pos[i + 2]! * 5e3)}`;
    keys.push(key);
    if (!sums.has(key)) sums.set(key, new T.Vector3());
  }
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const seen = new Set<string>();
  for (const { start, count } of ranges)
    for (let i = start; i < start + count; i += 3) {
      const t = [index[i]!, index[i + 1]!, index[i + 2]!];
      const id = t.join();
      if (seen.has(id)) continue;
      seen.add(id);
      a.fromArray(pos, t[0]! * 3);
      b.fromArray(pos, t[1]! * 3).sub(a);
      c.fromArray(pos, t[2]! * 3).sub(a);
      b.cross(c);
      for (const k of t) sums.get(keys[k]!)!.add(b);
    }
  for (const v of sums.values()) v.normalize();
  const out = new Float32Array(pos.length);
  keys.forEach((key, i) => {
    a.copy(sums.get(key)!);
    // Light the face as one calm plane that turns away at the cheeks. Shade
    // then falls beside the features and never cuts through them.
    const y = pos[i * 3 + 1]!;
    if (y > 1.74 && !parts[i * 3]) {
      const turn = Math.atan2(pos[i * 3]!, 0.02 - pos[i * 3 + 2]!), k = abs(turn) / PI;
      const flat = turn * lerp(0.12, 1, step(k, 0.3, 0.62));
      b.set(sin(flat), 0.2 + (y - 1.97) * 0.5, -cos(flat)).normalize();
      a.lerp(b, 0.96 * step(y, 1.74, 1.8)).normalize();
    }
    a.toArray(out, i * 3);
  });
  return new T.BufferAttribute(out, 3);
}

let shared: Sculpt | undefined;
/** Sculpted once per page, because it is the same for everybody. */
export const castBody = () => (shared ??= sculpt());

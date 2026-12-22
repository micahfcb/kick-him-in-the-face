import * as T from "three";
import { toon } from "./toon.ts";

/** How the paint of a surface is filled in by the shader. */
const LOOK = {
  plain: 0,
  windows: 1,
  arches: 2,
  seats: 3,
  boards: 4,
  bands: 5,
  lamps: 6,
  lattice: 7,
  panels: 8,
} as const;
export type Skin = {
  look: keyof typeof LOOK;
  /** Size of one cell along the wall and in height. */
  wide?: number;
  tall?: number;
};
export type Point = [x: number, y: number, z: number];

type Bin = {
  position: number[];
  normal: number[];
  paint: number[];
  skin: number[];
  index: number[];
};

/** Directions in which the scenery is split, so that what lies behind the
 * camera is skipped. Slice 0 is centered on the landmark in the north. */
export const SLICES = 8;
export const sliceOf = (x: number, z: number) =>
  ((Math.round((Math.atan2(x, -z) / (Math.PI * 2)) * SLICES) % SLICES) + SLICES) % SLICES;

const paints = new Map<string, [number, number, number]>();
/** Bytes that the shader squares again, to keep dark tones smooth. */
function bytes(color: string) {
  let c = paints.get(color);
  if (!c) {
    const { r, g, b } = new T.Color(color);
    c = [r, g, b].map((v) => Math.round(Math.sqrt(v) * 255)) as [number, number, number];
    paints.set(color, c);
  }
  return c;
}

/** Outline of a block with cut corners, or of a round tower. */
export function block(w: number, d: number, cut = Math.min(w, d) * 0.12): [number, number][] {
  const x = w / 2,
    z = d / 2,
    c = Math.min(cut, x * 0.98, z * 0.98);
  return [
    [x - c, z], [x, z - c], [x, c - z], [x - c, -z],
    [c - x, -z], [-x, c - z], [-x, z - c], [c - x, z],
  ];
}
export const round = (r: number, sides = 12, rz = r): [number, number][] =>
  Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * rz];
  });

type StackOptions = Partial<Skin> & {
  /** Smooth around the outline, for round towers. */
  smooth?: boolean;
  /** Smooth from ring to ring as well, for domes and trees. */
  soft?: boolean;
  shine?: number;
  open?: boolean;
};

/** Builds scenery from a few rounded shapes into one painted mesh per slice.
 * Everything shares one material, so a city costs one draw per slice in view. */
export class Sculptor {
  private readonly bins: Bin[] = Array.from({ length: SLICES }, () => ({
    position: [], normal: [], paint: [], skin: [], index: [],
  }));
  private bin = this.bins[0]!;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private cos = 1;
  private sin = 0;
  private size = 1;

  /** Build something at a place, turned and scaled. */
  at(x: number, y: number, z: number, turn: number, size: number, build: () => void) {
    const { ox, oy, oz, cos, sin, size: old, bin } = this;
    this.ox = ox + (cos * x + sin * z) * old;
    this.oy = oy + y * old;
    this.oz = oz + (cos * z - sin * x) * old;
    this.cos = cos * Math.cos(turn) - sin * Math.sin(turn);
    this.sin = sin * Math.cos(turn) + cos * Math.sin(turn);
    this.size = old * size;
    this.bin = this.bins[sliceOf(this.ox, this.oz)]!;
    build();
    Object.assign(this, { ox, oy, oz, cos, sin, size: old, bin });
  }

  private vertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    paint: readonly number[], shine: number,
    u: number, v: number, look: number, seed: number,
  ) {
    const { bin, cos, sin, size } = this;
    bin.position.push(
      this.ox + (cos * x + sin * z) * size,
      this.oy + y * size,
      this.oz + (cos * z - sin * x) * size,
    );
    const length = Math.hypot(nx, ny, nz) || 1;
    bin.normal.push(
      ((cos * nx + sin * nz) / length) * 127,
      (ny / length) * 127,
      ((cos * nz - sin * nx) / length) * 127,
      0,
    );
    bin.paint.push(paint[0]!, paint[1]!, paint[2]!, shine * 255);
    bin.skin.push(u, v, look, seed);
    return bin.position.length / 3 - 1;
  }

  /** Four corners in turn, seen from outside against the clock. */
  quad(
    corners: readonly Point[], color: string,
    options: Partial<Skin> & {
      uv?: readonly [number, number][];
      normals?: readonly Point[];
      shine?: number;
      seed?: number;
    } = {},
  ) {
    const [a, b, , d] = corners as [Point, Point, Point, Point];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2],
      vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const flat: Point = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const paint = bytes(color), look = LOOK[options.look ?? "plain"];
    const ids = corners.map(([x, y, z], i) => {
      const n = options.normals?.[i] ?? flat,
        uv = options.uv?.[i] ?? [0, 0];
      return this.vertex(x, y, z, n[0], n[1], n[2], paint, options.shine ?? 0,
        uv[0], uv[1], look, options.seed ?? 0);
    });
    this.bin.index.push(ids[0]!, ids[1]!, ids[2]!);
    if (ids.length > 3) this.bin.index.push(ids[0]!, ids[2]!, ids[3]!);
  }

  /** Rings of one outline above each other: `[height, scale, scale in z]`.
   * Makes blocks, towers, domes, cones, pyramids and trees. */
  stack(
    x: number, z: number, outline: readonly [number, number][],
    rings: readonly (readonly [number, number, number?])[],
    color: string, options: StackOptions = {},
  ) {
    const { smooth = false, soft = false, look = "plain", wide = 2, tall = 2.6, shine = 0 } = options;
    const n = outline.length, paint = bytes(color), kind = LOOK[look],
      seed = Math.abs((x * 7.31 + z * 3.17 + rings.length * 1.7) % 17);
    const radius = Math.max(...outline.map(([a, b]) => Math.hypot(a, b)));
    // Lean of each band of the wall, up or down.
    const lean = rings.slice(1).map(([y, s], j) => {
      const [y0, s0] = rings[j]!;
      return Math.atan2((s0 - s) * radius, Math.abs(y - y0) + 1e-6);
    });
    for (let j = 0; j + 1 < rings.length; j++) {
      const [y0, sx0, sz0 = sx0] = rings[j]!,
        [y1, sx1, sz1 = sx1] = rings[j + 1]!;
      const low = soft && j > 0 ? (lean[j]! + lean[j - 1]!) / 2 : lean[j]!,
        high = soft && j + 2 < rings.length ? (lean[j]! + lean[j + 1]!) / 2 : lean[j]!;
      let along = 0;
      for (let i = 0; i < n; i++) {
        const p = outline[i]!, q = outline[(i + 1) % n]!;
        const ex = q[0] - p[0], ez = q[1] - p[1], length = Math.hypot(ex, ez) || 1;
        const face = [-ez / length, ex / length] as const;
        const normal = (o: readonly [number, number], a: number): Point => {
          const h = Math.hypot(o[0], o[1]) || 1;
          const [nx, nz] = smooth || soft ? [o[0] / h, o[1] / h] : face;
          return [nx * Math.cos(a), Math.sin(a), nz * Math.cos(a)];
        };
        // Whole windows on every wall.
        const count = Math.max(1, Math.round(length / wide)),
          u0 = look === "windows" || look === "arches" ? 0 : along,
          u1 = u0 + (look === "windows" || look === "arches" ? count : length / wide);
        const put = (o: readonly [number, number], y: number, sx: number, sz: number, a: number, u: number) => {
          const m = normal(o, a);
          return this.vertex(x + o[0] * sx, y, z + o[1] * sz, m[0], m[1], m[2], paint, shine,
            u, y / tall, length < wide * 0.55 && (look === "windows" || look === "arches") ? 0 : kind, seed + i);
        };
        const a = put(p, y0, sx0, sz0, low, u0), b = put(q, y0, sx0, sz0, low, u1),
          c = put(q, y1, sx1, sz1, high, u1), d = put(p, y1, sx1, sz1, high, u0);
        // Outlines run against the clock seen from above, front first.
        this.bin.index.push(a, b, c, a, c, d);
        along = u1;
      }
    }
    const [y, sx, sz = sx] = rings[rings.length - 1]!;
    if (options.open || sx < 0.02) return;
    const ids = outline.map(([a, b]) =>
      this.vertex(x + a * sx, y, z + b * sz, 0, 1, 0, paint, shine, 0, 0, 0, 0));
    for (let i = 1; i + 1 < n; i++) this.bin.index.push(ids[0]!, ids[i]!, ids[i + 1]!);
  }

  /** A block from its foot, with cut edges and a soft top edge. */
  box(
    x: number, y: number, z: number, w: number, h: number, d: number,
    color: string, options: StackOptions & { cut?: number } = {},
  ) {
    const cut = options.cut ?? Math.min(w, d, h) * 0.1,
      s = 1 - (cut * 1.4) / Math.max(w, d);
    this.stack(x, z, block(w, d, cut),
      cut > 0.05 ? [[y, 1], [y + h - cut * 0.7, 1], [y + h, s]] : [[y, 1], [y + h, 1]],
      color, options);
  }

  /** A ball or an egg around a middle point. */
  ball(x: number, y: number, z: number, r: number, color: string, ry = r, sides = 9, options: StackOptions = {}) {
    const rings = Math.max(3, Math.round(sides * 0.55));
    this.stack(x, z, round(r, sides),
      Array.from({ length: rings + 1 }, (_, i) => {
        const a = (i / rings - 0.5) * Math.PI;
        return [y + Math.sin(a) * ry, Math.max(0.001, Math.cos(a))] as const;
      }), color, { soft: true, ...options });
  }

  /** Half a ball on a base, or an onion with `bulge` above 0. */
  dome(x: number, y: number, z: number, r: number, h: number, color: string, bulge = 0, sides = 14, options: StackOptions = {}) {
    const steps = bulge ? 8 : 5;
    this.stack(x, z, round(r, sides),
      Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const s = bulge
          ? (1 - t) ** 0.62 * (1 + bulge * Math.sin(Math.min(1, t * 1.8) * Math.PI))
          : Math.cos((t * Math.PI) / 2);
        return [y + h * (bulge ? t : Math.sin((t * Math.PI) / 2)), Math.max(0.001, s)] as const;
      }), color, { soft: true, ...options });
  }

  cone(x: number, y: number, z: number, r: number, h: number, color: string, sides = 8, options: StackOptions = {}) {
    this.stack(x, z, sides === 4 ? block(r * 2, r * 2, 0) : round(r, sides),
      [[y, 1], [y + h, 0.001]], color, { smooth: sides > 6, ...options });
  }

  /** A silhouette with a front and a back: gables, arches, sails, hills. */
  cut(points: readonly [number, number][], back: number, front: number, color: string, options: Partial<Skin> & { shine?: number } = {}) {
    const shape = points.map(([x, y]) => new T.Vector2(x, y));
    if (T.ShapeUtils.isClockWise(shape)) shape.reverse();
    const paint = bytes(color), look = LOOK[options.look ?? "plain"];
    for (const [z, nz] of [[front, 1], [back, -1]] as const) {
      const ids = shape.map((p) => this.vertex(p.x, p.y, z, 0, 0, nz, paint, options.shine ?? 0,
        p.x / (options.wide ?? 2), p.y / (options.tall ?? 2.6), look, 3));
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(shape, []) as [number, number, number][])
        this.bin.index.push(ids[a]!, ids[nz > 0 ? b : c]!, ids[nz > 0 ? c : b]!);
    }
    shape.forEach((p, i) => {
      const q = shape[(i + 1) % shape.length]!;
      this.quad([[p.x, p.y, back], [q.x, q.y, back], [q.x, q.y, front], [p.x, p.y, front]], color);
    });
  }

  /** A gabled roof along z. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    this.at(x, y, z, 0, 1, () => this.cut([[-w / 2, 0], [w / 2, 0], [0, h]], -d / 2, d / 2, color));
  }

  /** A bent bar through points: struts, arches, cables, rails. */
  tube(points: readonly Point[], r: number, color: string, sides = 4, end = r, shine = 0) {
    const side = new T.Vector3(), up = new T.Vector3(), run = new T.Vector3();
    const paint = bytes(color);
    let last: number[] = [];
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
      run.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      side.set(0, 0, 1);
      if (Math.abs(run.z) > 0.9) side.set(1, 0, 0);
      up.crossVectors(side, run).normalize();
      side.crossVectors(run, up);
      const width = T.MathUtils.lerp(r, end, i / Math.max(1, points.length - 1));
      const ring = Array.from({ length: sides }, (_, k) => {
        const t = ((k + 0.5) / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        return this.vertex(p[0] + nx * width, p[1] + ny * width, p[2] + nz * width, nx, ny, nz, paint, shine, 0, 0, 0, 0);
      });
      if (last.length)
        for (let k = 0; k < sides; k++) {
          const m = (k + 1) % sides;
          this.bin.index.push(last[k]!, ring[m]!, last[m]!, last[k]!, ring[k]!, ring[m]!);
        }
      last = ring;
    });
  }

  /** One geometry per slice. Empty slices give null. */
  finish(): (T.BufferGeometry | null)[] {
    return this.bins.map((bin) => {
      if (!bin.index.length) return null;
      const g = new T.BufferGeometry(), count = bin.position.length / 3;
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(bin.position), 3));
      g.setAttribute("normal", new T.BufferAttribute(new Int8Array(bin.normal), 4, true));
      g.setAttribute("paint", new T.BufferAttribute(new Uint8Array(bin.paint), 4, true));
      g.setAttribute("skin", new T.BufferAttribute(new Float32Array(bin.skin), 4));
      g.setIndex(new T.BufferAttribute(count > 65535 ? new Uint32Array(bin.index) : new Uint16Array(bin.index), 1));
      g.computeBoundingSphere();
      return g;
    });
  }
}

/** The one material of stands, city and trees. Windows, arches, seats, boards
 * and lamps are drawn by the shader, so detail costs no triangles. */
export function sceneryMaterial() {
  const uniforms = {
    /** Share of lit windows, then the power of the lamps. */
    uDusk: { value: new T.Vector2(0, 0) },
    uLamp: { value: new T.Color("#ffc861") },
    uGlass: { value: new T.Color("#35506e") },
  };
  const material = toon({
    gloss: 0.05,
    rim: 0.35,
    weathered: 1,
    hooks: {
      uniforms,
      vertexHead: /* glsl */ `
        attribute vec4 paint, skin;
        varying vec4 vPaint;
        varying vec4 vSkin;
        varying float vStar;
        // Where the landmark stands.
        float starAt(vec3 p) { return step(p.z, -165.0) * step(-206.0, p.z) * step(abs(p.x), 62.0); }`,
      vertex: "vPaint = paint; vSkin = skin;",
      place: /* glsl */ `
        vStar = starAt(world.xyz);
        // The landmark stands in the clearest air of all.
        haze *= 1.0 - 0.42 * vStar;`,
      surfaceHead: /* glsl */ `
        varying vec4 vPaint;
        varying vec4 vSkin;
        varying float vStar;
        uniform vec2 uDusk;
        uniform vec3 uLamp, uGlass;
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float inside(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }`,
      surface: /* glsl */ `
        albedo *= vPaint.rgb * vPaint.rgb;
        // A strong edge light and a dark far side cut the landmark out.
        rim = mix(rim, 1.5, vStar);
        albedo *= 1.0 - 0.34 * vStar * smoothstep(0.15, -0.35, normal.x * uSun.x + normal.z * uSun.z);
        glow += albedo * vPaint.a * uDusk.y;
        vec2 uv = vSkin.xy, wide = fwidth(uv) + 1e-4, cell = floor(uv), f = fract(uv) - 0.5;
        float look = floor(vSkin.z + 0.5), seed = floor(vSkin.w + 0.5);
        // Fine detail melts into its mean tone before it can flicker.
        float near = 1.0 - smoothstep(0.35, 0.9, max(wide.x, wide.y));
        if (look > 0.5 && look < 2.5) {
          vec2 e = abs(f + vec2(0.0, 0.04)) - vec2(0.27, 0.33);
          float hole;
          if (look < 1.5) hole = inside(e.x, wide.x) * inside(e.y, wide.y);
          else {
            // A round arch: straight sides, half a circle on top.
            vec2 q = vec2(f.x, max(0.0, f.y - 0.1));
            hole = inside((length(q) - 0.33), max(wide.x, wide.y)) * inside(-f.y - 0.42, wide.y);
          }
          float on = step(1.0 - uDusk.x, dice(cell + seed * 7.0));
          float upper = f.y + 0.5;
          vec3 glass = mix(albedo * 0.35, uGlass, 0.55) * (0.75 + 0.6 * upper);
          vec3 trim = albedo * (1.0 + 0.16 * inside(abs(f.y + 0.43) - 0.045, wide.y) * near);
          albedo = mix(trim, glass, mix(0.36, hole, near));
          float lit = on * mix(0.3, hole, near) * uDusk.y;
          albedo = mix(albedo, uLamp * 0.5, lit * 0.7);
          glow += uLamp * lit * 0.8;
        } else if (look > 2.5 && look < 3.5) {
          // Rows of seats: a dark step, then the seats with gaps between them.
          float step_ = inside(f.y + 0.2, wide.y);
          float gap = inside(0.40 - abs(f.x), wide.x) * near;
          albedo *= mix(0.72, mix(1.08, 0.42, step_) * (1.0 - 0.3 * gap), near);
        } else if (look > 3.5 && look < 4.5) {
          // Boards with invented signs: ball, chevrons, star rays, waves.
          float kind = floor(dice(vec2(cell.x, 3.0 + seed)) * 4.0);
          vec2 q = f * vec2(4.0, 1.0);
          float r = length(q), mark;
          if (kind < 0.5) mark = inside(abs(r - 0.25) - 0.075, wide.y) + inside(r - 0.09, wide.y)
            + inside(abs(abs(q.x) - 1.1) - 0.32, wide.x * 4.0) * inside(abs(q.y) - 0.07, wide.y);
          else if (kind < 1.5) mark = inside(abs(fract(q.x + abs(q.y) * 0.8) - 0.5) - 0.2, wide.x * 4.0) * inside(abs(q.y) - 0.32, wide.y);
          else if (kind < 2.5) mark = inside(r - 0.2 - 0.1 * cos(5.0 * atan(q.x, q.y)), wide.y)
            + inside(length(vec2(abs(q.x) - 1.0, q.y)) - 0.14, wide.y);
          else mark = inside(abs(q.y - 0.16 * sin(q.x * 6.0)) - 0.1, wide.y);
          mark = clamp(mark, 0.0, 1.0) * near + 0.3 * (1.0 - near);
          float rail = inside(0.4 - abs(f.y), wide.y);
          vec3 paper = mix(albedo, vec3(0.93, 0.92, 0.86), step(0.5, dice(vec2(cell.x, seed))));
          vec3 ink = mix(vec3(0.93, 0.92, 0.86), albedo, step(0.5, dice(vec2(cell.x, seed))));
          albedo = mix(mix(paper, ink, mark), vec3(0.05, 0.08, 0.16), rail * near);
          glow += albedo * uDusk.y * 0.16;
        } else if (look > 4.5 && look < 5.5) {
          albedo *= 1.0 - 0.22 * inside(0.36 - abs(f.y), wide.y) * near;
        } else if (look > 5.5 && look < 6.5) {
          float bulb = inside(length(f) - 0.36, max(wide.x, wide.y));
          bulb = mix(0.4, bulb, near);
          albedo = mix(albedo * 0.3, vec3(1.0, 0.97, 0.88), bulb);
          glow += vec3(1.0, 0.93, 0.76) * bulb * (0.25 + uDusk.y);
        } else if (look > 7.5) {
          // Large painted boards along the front wall: a sun, a hill, a kite
          // and a wave take turns. Only the upper half shows over the signs.
          vec2 q = vec2(f.x * 5.2, (vSkin.y - 0.76) * 4.2);
          float kind = mod(cell.x + seed, 4.0), mark, soft_ = max(wide.x * 5.2, wide.y * 4.2);
          if (kind < 0.5) mark = inside(length(q - vec2(0.0, -0.9)) - 1.35, soft_) - inside(abs(length(q - vec2(0.0, -0.9)) - 0.95) - 0.14, soft_);
          else if (kind < 1.5) mark = inside(q.y - 0.75 + abs(q.x + 0.5) * 0.9, soft_) + inside(q.y - 0.2 + abs(q.x - 1.2) * 0.9, soft_);
          else if (kind < 2.5) mark = inside(abs(abs(q.x) - 1.15) + abs(q.y) - 0.72, soft_);
          else mark = inside(q.y - 0.42 * sin(q.x * 2.4), soft_);
          mark = clamp(mark, 0.0, 1.0);
          vec3 cream = vec3(0.93, 0.89, 0.76);
          float flip = mod(cell.x, 2.0);
          albedo = mix(mix(albedo, cream, flip), mix(cream, albedo, flip), mark);
          albedo = mix(albedo, vec3(0.05, 0.08, 0.16), 0.8 * max(inside(0.485 - abs(f.x), wide.x), inside(0.95 - vSkin.y, wide.y)));
        } else if (look > 6.5) {
          // Crossed struts of an iron tower.
          float x_ = min(abs(f.x - f.y), abs(f.x + f.y));
          float bar = max(inside(x_ - 0.09, wide.x + wide.y), inside(0.41 - max(abs(f.x), abs(f.y)), wide.x + wide.y));
          albedo *= mix(0.5, 1.0, mix(0.6, bar, near));
        }`,
    },
  });
  return { material, uniforms };
}

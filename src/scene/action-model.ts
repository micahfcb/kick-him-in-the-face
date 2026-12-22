import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { weld } from "./batch.ts";
import { glass } from "./sight.ts";
import { addHooks, inkMaterial, toon, type Hooks } from "./toon.ts";

/** What the shader does with a part, kept in `finish.y`. */
export const PART = {
  still: 0,
  /** Rolls around the x axis through (height, z) in `axle`. */
  wheel: 1,
  /** Drops and leans inward with the alarm: an angry eyebrow. */
  brow: 2,
  /** Shines in the color of the state. */
  beacon: 3,
  /** Shines warm, and red with the alarm. */
  eye: 4,
  /** Turns around the z axis through (x, height) in `axle`. */
  propeller: 5,
  /** Shines in its own color. */
  lamp: 6,
} as const;

type Vector = readonly [number, number, number];
type PartOptions = {
  at?: Vector;
  turn?: Vector;
  scale?: Vector;
  gloss?: number;
  kind?: keyof typeof PART;
  axle?: readonly [number, number];
  /** Takes the color of each copy. */
  paint?: boolean;
  /** Move single points before the part is placed. Edges stay round. */
  bend?: (point: T.Vector3) => void;
  /** Keep hard edges between faces. */
  hard?: boolean;
};

/** A box with round edges: the basic shape of every toy in the game. */
export const soft = (w: number, h: number, d: number, radius: number, steps = 1) =>
  new RoundedBoxGeometry(w, h, d, steps, radius);
/** A round body from a list of [radius, height] pairs, around the y axis. */
export const turned = (outline: readonly (readonly [number, number])[], segments = 16) =>
  new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(Math.max(0, r), y)), segments);

/** Collects painted parts into one model: one geometry, one draw. */
export function sculpt() {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    finish: number[] = [],
    axis: number[] = [],
    index: number[] = [];
  const place = new T.Matrix4(),
    turning = new T.Matrix3(),
    v = new T.Vector3(),
    c = new T.Color();
  return {
    add(source: T.BufferGeometry, paint: string, options: PartOptions = {}) {
      const { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], gloss = 0.25, kind = "still", axle = [0, 0] } = options;
      let g = source;
      const points = g.getAttribute("position") as T.BufferAttribute;
      if (options.bend)
        for (let i = 0; i < points.count; i++) {
          options.bend(v.fromBufferAttribute(points, i));
          points.setXYZ(i, v.x, v.y, v.z);
        }
      if (options.hard) {
        if (g.index) g = g.toNonIndexed();
        g.deleteAttribute("uv");
      } else {
        // Shared corners give round light over the edges.
        g = weld(g, 1e-4);
      }
      g.computeVertexNormals();
      place.compose(
        v.set(...at).clone(),
        new T.Quaternion().setFromEuler(new T.Euler(...turn)),
        new T.Vector3(...scale),
      );
      turning.getNormalMatrix(place);
      const flip = place.determinant() < 0;
      const start = position.length / 3;
      const p = g.getAttribute("position"),
        n = g.getAttribute("normal");
      c.set(paint);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(place);
        position.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(turning).normalize();
        normal.push(v.x, v.y, v.z);
        color.push(c.r, c.g, c.b);
        finish.push(gloss, PART[kind], options.paint ? 1 : 0);
        axis.push(axle[0], axle[1]);
      }
      const total = g.index?.count ?? p.count;
      for (let i = 0; i < total; i += 3) {
        const corner = (k: number) => start + (g.index ? g.index.getX(i + k) : i + k);
        index.push(corner(0), corner(flip ? 2 : 1), corner(flip ? 1 : 2));
      }
      g.dispose();
      source.dispose();
      return this;
    },
    build() {
      const g = new T.BufferGeometry();
      for (const [name, values, size] of [
        ["position", position, 3],
        ["normal", normal, 3],
        ["color", color, 3],
        ["finish", finish, 3],
        ["axle", axis, 2],
      ] as const)
        g.setAttribute(name, new T.Float32BufferAttribute(values, size));
      g.setIndex(index);
      g.computeBoundingSphere();
      return g;
    },
  };
}

/** For models without moving parts: gifts, traps, trophy, podium. The copy's
 * color tints the parts marked `paint`. */
const PROP: Hooks = {
  vertexHead: "attribute vec3 finish; varying vec2 vFinish;",
  vertex: /* glsl */ `
    vFinish = vec2(finish.x, step(5.5, finish.y));
    #ifdef USE_INSTANCING_COLOR
      vColor = mix(color, color * instanceColor, finish.z);
    #endif`,
  surfaceHead: "varying vec2 vFinish;",
  surface: "gloss = vFinish.x; glow += albedo * vFinish.y;",
};
export function propMaterial(glow = 0, thin = { value: 0 }) {
  const material = toon({ vertexColors: true, hooks: glow ? { ...PROP, surface: `${PROP.surface} glow += albedo * ${glow.toFixed(2)};` } : PROP });
  // All props share one program, also the few that can turn see-through.
  addHooks(material, glass(thin));
  return material;
}

let line: T.Material | undefined;
/** The silhouette shared by all props. It is made again after a release. */
export function propInk() {
  if (!line) {
    line = inkMaterial({ width: 1.9 });
    line.addEventListener("dispose", () => (line = undefined));
  }
  return line;
}

/** Opacity for a lit material, without marking what is behind it as shining. */
export function clearCoat<M extends T.Material>(material: M, opacity: number): M {
  Object.assign(material, {
    transparent: true,
    opacity,
    depthWrite: false,
    forceSinglePass: true,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  });
  return material;
}

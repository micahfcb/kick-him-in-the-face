import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BALL_MODEL_RADIUS } from "../visual-scale.ts";
import { toon, unlit, type Hooks } from "./toon.ts";

/** What the shader knows about one ball, packed in one exact float:
 * the second color with 7 bits per channel, and three switches. */
export const LOOSE = 0;
export function ballLook(accent: T.Color, electric: boolean, burning: boolean) {
  const bits = (v: number) => Math.round(Math.sqrt(Math.min(1, v)) * 127);
  const color = ((bits(accent.r) << 7) | bits(accent.g)) << 7 | bits(accent.b);
  return color * 8 + 1 + (electric ? 2 : 0) + (burning ? 4 : 0);
}

const HOOKS: Hooks = {
  vertexHead: /* glsl */ `
attribute float instanceValue;
varying vec3 vBall;
varying vec3 vTrim;
varying vec3 vSwitch;
varying mat3 vTurn;`,
  // World directions of the ball's own axes, to turn the bumps of the panels.
  place: "vTurn = mat3(normalize(placing[0].xyz), normalize(placing[1].xyz), normalize(placing[2].xyz));",
  vertex: /* glsl */ `
vBall = position;
float bits = instanceValue;
vSwitch = vec3(mod(bits, 2.0), mod(floor(bits / 2.0), 2.0), mod(floor(bits / 4.0), 2.0));
bits = floor(bits / 8.0);
vTrim = vec3(floor(bits / 16384.0), mod(floor(bits / 128.0), 128.0), mod(bits, 128.0)) / 127.0;
vTrim *= vTrim;`,
  surfaceHead: /* glsl */ `
uniform float uTime;
varying vec3 vBall;
varying vec3 vTrim;
varying vec3 vSwitch;
varying mat3 vTurn;
/** How far a point is inside a pentagon, and its distance to the next seam. */
vec2 panel(vec3 d) {
  const float A = 0.5257, B = 0.8507;
  vec3 e = vec3(A * d.y + B * d.z, A * d.x + B * d.y, B * d.x + A * d.z);
  vec3 g = abs(vec3(A * d.y - B * d.z, A * d.x - B * d.y, B * d.x - A * d.z));
  vec3 hi = max(e, g), lo = min(e, g);
  float one = max(hi.x, max(hi.y, hi.z));
  float three = min(hi.x, min(hi.y, hi.z));
  float two = hi.x + hi.y + hi.z - one - three;
  float four = max(lo.x, max(lo.y, lo.z));
  float third = max(three, four), last = min(three, four);
  float pent = 1.0646 * one - 0.4585 * (one + two + third);
  return vec2(pent, min(abs(pent) * 2.1, pent > 0.0 ? 1.0 : (third - last) * 0.62));
}
/** Cushioned panels: they curve down into the stitches. */
float cushion(vec3 r) { return smoothstep(0.0, 0.11, panel(abs(r)).y); }`,
  // A football has a pentagon on each corner of an icosahedron. Six axes hold
  // the twelve corners. The nearest three decide the panel and its seam, so
  // the panels are exact at every size without any geometry.
  surface: /* glsl */ `
vec3 r = normalize(vBall);
vec2 at = panel(abs(r));
float pent = at.x, seam = at.y;
float soft = fwidth(seam) + 0.004;
float isPent = smoothstep(-soft * 0.4, soft * 0.4, pent);
vec3 navy = vec3(0.012, 0.022, 0.055);
vec3 five = mix(navy, vTrim, vSwitch.x * step(0.0, r.x * r.y * r.z));
albedo = mix(albedo, five, isPent);
float calm = 1.0 - smoothstep(0.05, 0.14, soft);
if (calm > 0.0) {
  vec3 across = normalize(cross(r, abs(r.y) < 0.8 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 along = cross(r, across);
  float height = cushion(r);
  vec3 slope = across * (cushion(r + across * 0.02) - height) + along * (cushion(r + along * 0.02) - height);
  normal = normalize(normal - vTurn * slope * 1.5 * calm);
}
albedo *= mix(1.0, 0.34, (1.0 - smoothstep(0.012, 0.012 + soft, seam)) * (0.35 + 0.65 * calm) * (1.0 - isPent * 0.6));
gloss = 0.62;
glow += albedo * 0.1 * vSwitch.x;
if (vSwitch.y > 0.5) {
  // Thunder: bright bolts crawl over the panels.
  float bolt = r.y * 3.0 + sin(r.x * 9.0 + uTime * 11.0) * 0.45 + sin(r.z * 17.0 - uTime * 17.0) * 0.28;
  float line = 1.0 - smoothstep(0.05, 0.17, abs(fract(bolt * 0.5 + uTime * 0.7) - 0.5));
  vec3 hot = mix(vec3(1.0, 0.72, 0.1), vec3(1.0, 0.98, 0.8), line);
  albedo = mix(albedo, hot, max(line, isPent * 0.85));
  glow += hot * max(line * 0.9, isPent * 0.45);
}
glow += albedo * 0.25 * vSwitch.z;`,
};

export const ballGeometry = () => new T.IcosahedronGeometry(BALL_MODEL_RADIUS, 3);
export const ballMaterial = () => toon({ gloss: 0.6, rim: 1.2, hooks: HOOKS });

/** The painted streak behind a kicked ball. It points along +z. `instanceValue`
 * 1 is a jagged flame for danger, 0 a smooth streak for the player's own shot. */
export function trailParts() {
  const rows = 7, cols = 10;
  const pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      pos.push(Math.cos(a), Math.sin(a), j / rows);
      if (j && i) {
        const k = j * (cols + 1) + i;
        index.push(k, k - 1, k - cols - 1, k - 1, k - cols - 2, k - cols - 1);
      }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(pos, 3));
  geometry.setIndex(index);
  const material = unlit({
    side: T.DoubleSide,
    glows: 0.75,
    hooks: {
      vertexHead: /* glsl */ `
attribute float instanceValue;
varying vec3 vStreak;`,
      vertex: /* glsl */ `
float along = position.z, turn = atan(position.y, position.x), teeth = cos(turn * 5.0);
float jag = instanceValue * (0.5 + 0.5 * cos(turn * 5.0 + along * 5.0 - uTime * 26.0));
float girth = (1.0 - along) * (0.65 + 0.35 * smoothstep(0.0, 0.2, along));
transformed = vec3(position.xy * girth * (1.0 - 0.72 * jag * along), along * (1.0 + 0.3 * jag));
transformed.xy += instanceValue * along * 0.16 * vec2(sin(along * 9.0 - uTime * 31.0), cos(along * 8.0 - uTime * 27.0));
vStreak = vec3(along, teeth, instanceValue);`,
      surfaceHead: "varying vec3 vStreak;",
      surface: /* glsl */ `
float edge = vStreak.x + 0.09 * vStreak.z * vStreak.y;
vec3 core = mix(vec3(1.0), vec3(1.0, 0.86, 0.25), vStreak.z);
albedo = mix(mix(core, albedo, smoothstep(0.22, 0.3, edge)), albedo * mix(0.72, 0.5, vStreak.z), smoothstep(0.62, 0.68, edge));`,
    },
  });
  return { geometry, material };
}

/** A red ring on the grass with three arrowheads in the way of the ball. */
export function dangerGeometry(ring: T.BufferGeometry) {
  const arrow = (z: number, size: number) => {
    const g = new T.BufferGeometry();
    const p = [[0, 0, -0.62], [-0.62, 0, 0.3], [0, 0, 0.02], [0, 0, -0.62], [0, 0, 0.02], [0.62, 0, 0.3]];
    g.setAttribute("position", new T.Float32BufferAttribute(p.flatMap(([x, y, k]) => [x! * size, y!, k! * size + z]), 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(p.flatMap(() => [0, 1, 0]), 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(p.flatMap(() => [0, 0]), 2));
    return g;
  };
  const parts = [ring.toNonIndexed(), arrow(-1.35, 0.62), arrow(-2.2, 0.5), arrow(-2.95, 0.38)];
  ring.dispose();
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

/** Two curved wings around the ball; the whole thing spins like a boomerang. */
export function boomerangGeometry() {
  const shape = new T.Shape(), points: [number, number][] = [];
  for (let i = 0; i <= 10; i++)
    points.push([(i / 10) * 2.05, 0.6 + 0.42 * Math.sin((i / 10) ** 1.6 * Math.PI * 0.92)]);
  for (let i = 10; i >= 0; i--) points.push([(i / 10) * 2.05, 0.54]);
  shape.setFromPoints(points.map(([a, r]) => new T.Vector2(Math.cos(a) * r, Math.sin(a) * r)));
  const one = new T.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045);
  const two = one.clone().rotateZ(Math.PI);
  const merged = mergeGeometries([one, two]).rotateX(-Math.PI / 2);
  one.dispose();
  two.dispose();
  return merged;
}

import * as T from "three";
import { arenaRadius, ground } from "../field.ts";
import type { Mood } from "./mood.ts";
import { toon } from "./toon.ts";

const CELL = 2.6;
/** The turf ends behind the perimeter boards. */
export const TURF_EDGE = arenaRadius + 25;

/** One gently rolling disc. Bands, lines and wear are painted per pixel, so
 * the mesh only carries the hills. */
export function turfGeometry() {
  const half = Math.ceil((TURF_EDGE + 1) / CELL),
    columns = half * 2 + 1;
  const ids = new Int32Array(columns * columns).fill(-1);
  const position: number[] = [],
    normal: number[] = [],
    indices: number[] = [];
  const vertex = (ix: number, iz: number) => {
    const key = (iz + half) * columns + ix + half;
    if (ids[key]! >= 0) return ids[key]!;
    const x = ix * CELL,
      z = iz * CELL;
    position.push(x, ground(x, z), z);
    const nx = ground(x - 0.5, z) - ground(x + 0.5, z),
      nz = ground(x, z - 0.5) - ground(x, z + 0.5),
      length = Math.hypot(nx, 1, nz);
    normal.push(nx / length, 1 / length, nz / length);
    return (ids[key] = position.length / 3 - 1);
  };
  for (let iz = -half; iz < half; iz++)
    for (let ix = -half; ix < half; ix++) {
      const x = (ix + 0.5) * CELL,
        z = (iz + 0.5) * CELL;
      if (Math.hypot(x, z) > TURF_EDGE) continue;
      const a = vertex(ix, iz),
        b = vertex(ix, iz + 1),
        c = vertex(ix + 1, iz),
        d = vertex(ix + 1, iz + 1);
      indices.push(a, b, c, b, d, c);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** What is painted on the grass, for the turf itself and for each blade.
 * `w` is the size of a pixel on the ground along x and z. */
export const PITCH_GLSL = /* glsl */ `
uniform vec3 turfLight, turfDark, turfTip, linePaint;
uniform float lineShade;
float cover(float far, float w) {
  return clamp((0.19 - far) / w + 0.5, 0.0, 1.0) * min(1.0, 0.62 / w);
}
float frame(vec2 a, vec2 half_, vec2 w) {
  vec2 d = abs(a - half_), within = step(a, half_ + 0.19);
  return max(cover(d.x, w.x) * within.y, cover(d.y, w.y) * within.x);
}
float circle(vec2 p, float r, vec2 w) {
  float far = length(p);
  vec2 n = abs(p) / max(far, 0.01);
  return cover(abs(far - r), dot(n, w));
}
/** White lines of a full-size pitch, 1 on the paint. */
float pitchLines(vec2 p, vec2 w) {
  vec2 a = abs(p);
  float on = frame(a, vec2(60.0, 84.0), w);
  on = max(on, cover(a.y, w.y) * step(a.x, 60.0));
  on = max(on, circle(p, 12.0, w));
  // Both goal areas are open toward the goal line, which the frame draws.
  vec2 box = vec2(a.x, 84.0 - a.y);
  on = max(on, frame(box, vec2(28.0, 30.0), w) * step(a.y, 84.2));
  on = max(on, frame(box, vec2(12.0, 10.0), w) * step(a.y, 84.2));
  vec2 spot = a - vec2(0.0, 65.0);
  on = max(on, circle(spot, 16.0, w) * step(a.y, 54.0));
  on = max(on, circle(a - vec2(60.0, 84.0), 3.0, w) * step(a.x, 60.0) * step(a.y, 84.0));
  return on;
}
/** 1 on the lines and a hand's width around them, where the snow is swept. */
float sweptAt(vec2 p) {
  return smoothstep(0.05, 0.4, pitchLines(p, vec2(4.4)) * 11.5);
}
/** Where rain gathers: patches, and more of them in the hollows. */
float poolDepth(vec2 p, float height) {
  return texture2D(uNoise, p * vec2(0.057, 0.083) + 0.37).r * 0.8
    + texture2D(uNoise, p * vec2(0.019, 0.027)).g * 0.2 - height * 0.03;
}
/** Where the wind heaps up snow. */
float driftDepth(vec2 p) {
  return texture2D(uNoise, p * 0.017).r * 0.78 + texture2D(uNoise, p * 0.071).g * 0.22;
}
/** Grass color at a place: mowing bands, soft tones, wear. */
vec3 pitchPaint(vec2 p, vec2 w, vec2 noise) {
  float t = 0.25 - abs(fract(p.y / 24.0 + 0.25) - 0.5);
  float band = clamp(t * 24.0 / (w.y + 0.3) + 0.5, 0.0, 1.0);
  float cross_ = 0.25 - abs(fract(p.x / 24.0 + 0.25) - 0.5);
  cross_ = clamp(cross_ * 24.0 / (w.x + 0.3) + 0.5, 0.0, 1.0);
  vec2 a = abs(p);
  // Outside the lines the grass is cut longer and lies in shade tones.
  float field = 1.0 - smoothstep(0.0, 0.8, max(a.x - 61.5, a.y - 85.5));
  vec3 c = mix(turfDark, turfLight, mix(0.25 + 0.2 * cross_, band * 0.86 + cross_ * 0.14, field));
  c *= 0.88 + 0.24 * noise.x;
  // Boots thin the grass in front of the goals and at the kickoff spot.
  float mouth = length((a - vec2(0.0, 80.0)) * vec2(0.075, 0.13));
  float worn = 1.15 - min(mouth, min(0.35 + length(a - vec2(0.0, 65.0)) * 0.3, length(p) * 0.24));
  worn = smoothstep(0.5, 0.95, worn * 0.62 + noise.y * 0.6 - 0.12) * 0.55;
  return mix(c, vec3(0.36, 0.30, 0.11) * (0.8 + 0.4 * noise.y), worn);
}
`;

/** A tile of painted grass strokes. Red is light and shade around one half,
 * green is a slower clump tone. Made once; mipmaps calm it with distance. */
function strokesTexture(size = 256) {
  let seed = 90210;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const tone = new Float32Array(size * size).fill(0.4),
    data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) =>
    (((y % size) + size) % size) * size + (((x % size) + size) % size);
  for (let i = 0; i < size * 14; i++) {
    const x = rand() * size,
      y = rand() * size,
      length = 9 + rand() * 15,
      lean = (rand() - 0.5) * 1.5,
      wide = 1.1 + rand() * 1.5,
      bright = 0.26 + 0.62 * rand();
    for (let s = 0; s < length; s++) {
      const u = s / length,
        half = wide * (1 - u),
        middle = x + lean * s * u;
      for (let k = Math.ceil(-half); k <= half; k++) {
        const p = at(Math.round(middle + k), Math.round(y - s));
        // Dark at the root, light at the tip.
        tone[p] = 0.2 + (bright - 0.2) * (0.35 + 0.65 * u);
      }
    }
  }
  let mean = 0;
  for (const v of tone) mean += v / tone.length;
  for (let i = 0; i < tone.length; i++)
    data.set([T.MathUtils.clamp((tone[i]! / mean) * 128, 0, 255), 0, 0, 255], i * 4);
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

/** Water and snow on the open turf, in place of the sheen that other surfaces
 * share: pools with soft banks that mirror a broken sky, and drifts with a
 * lit and a shaded side. */
const GROUND_WATER_GLSL = /* glsl */ `
vec3 turfWater(vec3 c, vec3 n, vec3 v, vec2 p, float sun) {
  float wet = uAirMood.x * (1.0 - uAirMood.y);
  if (wet <= 0.1) return c;
  float grazing = 1.0 - max(0.0, dot(n, v));
  c += uFogColor * grazing * grazing * 0.1;
  float depth = poolDepth(p, vWorld.y);
  // Soaked grass is darker all around the water.
  c *= 1.0 - 0.26 * smoothstep(0.55, 0.64, depth);
  float pool = smoothstep(0.632, 0.662, depth);
  if (pool <= 0.0) return c;
  // Clouds in the mirror: looked up along the reflected ray, so they slide
  // over the water as the viewer moves. Drops make the edge tremble.
  vec3 ray = reflect(-v, normalize(vec3(n.x * 0.4, 1.0, n.z * 0.4)));
  float drops = texture2D(uNoise, p * 0.31 + uWind.z * 0.05).g - 0.5;
  float cloud = texture2D(uNoise, ray.xz / (ray.y + 0.22) * vec2(0.42, 0.3) + drops * 0.05).r;
  float bright = smoothstep(0.47, 0.56, cloud + 0.1 * drops);
  vec3 water = mix(uSkylight * vec3(0.1, 0.22, 0.34), uFogColor * vec3(0.82, 0.95, 1.0), bright * (0.45 + 0.55 * grazing));
  // A thin bright line where the water meets the bank.
  water += uFogColor * 0.3 * (1.0 - smoothstep(0.655, 0.675, depth));
  return mix(c, water * (0.8 + 0.2 * sun), pool * 0.88);
}
vec3 turfSnow(vec3 albedo, vec2 p, float open_) {
  if (uAirMood.y <= 0.0) return albedo;
  float depth = driftDepth(p), step_ = 1.6;
  float slope = depth - driftDepth(p + uSun.xz * step_);
  float drift = smoothstep(0.565, 0.67, depth) * open_;
  vec3 snow = mix(vec3(0.40, 0.58, 0.84), vec3(0.72, 0.82, 0.95), smoothstep(-0.05, 0.05, slope));
  return mix(albedo, snow, uAirMood.y * (0.07 * open_ + 0.72 * drift));
}
`;

/** The turf's material and the colors it shares with the blades. */
export function pitchLook() {
  const strokes = strokesTexture();
  const colors = {
    turfLight: { value: new T.Color() },
    turfDark: { value: new T.Color() },
    turfTip: { value: new T.Color() },
    linePaint: { value: new T.Color() },
    /** How far a line in shade keeps its own color, against the color of the sky. */
    lineShade: { value: 0 },
  };
  const material = toon({
    gloss: 0,
    rim: 0,
    weathered: 0.62,
    hooks: {
      uniforms: { ...colors, uStrokes: { value: strokes } },
      surfaceHead: /* glsl */ `
        uniform sampler2D uStrokes;
        uniform vec3 uWind;
        ${PITCH_GLSL}
        ${GROUND_WATER_GLSL}`,
      surface: /* glsl */ `
        vec2 p = vWorld.xz, w = fwidth(p) + 0.004;
        vec2 noise = vec2(texture2D(uNoise, p * 0.021).r, texture2D(uNoise, p * 0.083).g);
        albedo = pitchPaint(p, w, noise);
        float stroke = texture2D(uStrokes, p * vec2(0.19, 0.15)).r - 0.5;
        // Broad brush strokes keep the far turf alive where the fine ones melt.
        float broad = texture2D(uStrokes, p * vec2(0.017, 0.012) + 0.3).r - 0.5;
        float gust = sin(dot(p, vec2(0.11, 0.07)) - uWind.z * 1.9)
          + 0.45 * sin(dot(p, vec2(-0.31, 0.43)) - uWind.z * 4.3);
        albedo *= 1.0 + 0.9 * stroke + 0.32 * broad + 0.075 * uWind.x * gust;
        albedo = mix(albedo, turfTip, clamp(stroke * 0.7, 0.0, 0.3));
        float line = pitchLines(p, w);
        if (uAirMood.y > 0.5) {
          float swept = sweptAt(p) * (1.0 - 0.6 * smoothstep(0.15, 0.7, max(w.x, w.y)));
          weathered = mix(0.9, 0.0, swept);
          // A thin dusting between the strokes, and clean grass where it was swept.
          albedo = mix(albedo, vec3(0.86, 0.94, 1.0), (1.0 - swept) * clamp(0.1 + 0.5 * (noise.y - 0.45) + stroke * 0.5, 0.0, 0.3));
          albedo *= 1.0 - 0.12 * swept;
        }
        albedo = mix(albedo, linePaint, line * (0.95 + 0.5 * min(stroke, 0.0)));
        albedo = turfSnow(albedo, p, weathered * (1.0 - line));
        weathered *= 1.0 - line * lineShade;
        // The turf has its own water and snow.
        coat = 0.0;`,
      lit: /* glsl */ `
        // Paint in shade is a calm, darker grey.
        c *= 1.0 - vec3(0.34, 0.26, 0.36) * line * lineShade * (1.0 - sun);
        c = turfWater(c, normal, view, p, sun);`,
    },
  });
  return {
    material,
    colors,
    paint({ turf, weather }: Mood) {
      colors.turfLight.value.copy(turf.light);
      colors.turfDark.value.copy(turf.dark);
      colors.turfTip.value.copy(turf.tip);
      // White paint gets lost on snow, so winter pitches use blue.
      if (weather === "snow") colors.linePaint.value.set("#1743c0");
      else colors.linePaint.value.setRGB(0.93, 0.96, 0.95);
      // Less golden air over the grass, so that lines and players stay clear.
      material.toon.uHaze.value = weather === "sunset" ? 0.65 : 1;
      // A violet evening sky would paint a shaded white line violet.
      colors.lineShade.value = weather === "sunset" ? 1 : 0;
      // The low sun is strong enough: greener paint keeps the grass from
      // turning to mustard.
      if (weather === "sunset") {
        colors.turfLight.value.lerp(turf.dark, 0.42);
        colors.turfTip.value.lerp(turf.light, 0.3);
      }
    },
    dispose() {
      strokes.dispose();
      material.dispose();
    },
  };
}

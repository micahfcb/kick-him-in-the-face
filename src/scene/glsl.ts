import { GROUND_GLSL } from "./on-turf.ts";

/** Available in the vertex code of every toon and unlit material. */
export const VERTEX_GLSL = /* glsl */ `
uniform vec3 uSun, uFogColor, uFogSunward, uFog, uWind, uAirMood;
uniform float uTime;
varying vec4 vAir;
${GROUND_GLSL}
/** Haze between the eye and a point: color, and how much of it. */
vec4 airAt(vec3 world) {
  vec3 ray = world - cameraPosition;
  float far = length(ray);
  float depth = max(0.0, far - uFog.x) * uFog.y;
  float amount = 1.0 - exp2(-depth * sqrt(depth));
  amount *= mix(1.0, 0.45, clamp(world.y * uFog.z, 0.0, 1.0));
  float toward = max(0.0, dot(ray / max(far, 0.01), uSun));
  toward *= toward;
  toward *= toward;
  // Low sun fills even the near air with light.
  float veil = uAirMood.z * toward * smoothstep(4.0, 55.0, far);
  amount = min(max(amount, veil), 0.94);
  return vec4(mix(uFogColor, uFogSunward, max(toward, veil)), amount);
}
/** Sideways push of the wind at a world position, for something this limber. */
vec3 swayAt(vec3 world, float limber) {
  float gust = sin(dot(world.xz, vec2(0.11, 0.07)) - uWind.z * 1.9)
    + 0.45 * sin(dot(world.xz, vec2(-0.31, 0.43)) - uWind.z * 4.3);
  return vec3(uWind.x, 0.0, uWind.y) * (0.45 + gust * 0.55) * limber;
}
`;

/** Grading, vignette and conversion to screen values, for pixel or vertex code.
 * `at` is the place on the screen, 0 in the middle and 0.5 at the edges. */
export const GRADE_GLSL = /* glsl */ `
uniform vec4 uGrade;
uniform vec3 uGradeShadows;
uniform float uGlowPass;
/** Alpha of a solid pixel: how much it shines, for the glow pass. The canvas
 * itself must stay opaque. */
float shine(float glow) { return max(1.0 - uGlowPass, min(glow, 1.0)); }
// Medium precision is enough for a color, and twice as fast on many tablets.
mediump vec3 gradeAt(mediump vec3 c, vec2 at) {
  c = max(c * uGrade.x, 0.0);
  // Keep colors clean up to 0.75, then roll off so highlights never clip hard.
  // The fraction follows exp(-4t) closely.
  mediump vec3 t = max((c - 0.75) * 4.0, 0.0);
  c = min(c, 0.75) + 0.25 - 0.25 / (1.0 + t + 0.48 * t * t + 0.235 * t * t * t);
  // The sRGB curve from three square roots, within one step of 255.
  mediump vec3 a = sqrt(c), b = sqrt(a);
  c = max(0.585122381 * a + 0.783140355 * b - 0.368262736 * sqrt(b), 0.0);
  mediump float grey = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(grey), c, uGrade.y);
  c = (c - 0.5) * uGrade.z + 0.5;
  mediump vec3 dark = 1.0 - clamp(c, 0.0, 1.0);
  c += uGradeShadows * dark * dark * dark;
  return c * (1.0 - uGrade.w * smoothstep(0.12, 0.62, dot(at, at) * 1.3));
}
`;

/** The last step of every pixel, in both render paths: haze and grading.
 * Doing it here saves a full-screen pass. */
export const FINISH_GLSL = /* glsl */ `
${GRADE_GLSL}
uniform vec2 uScreen;
varying vec4 vAir;
vec3 finish(vec3 c) { return gradeAt(c, gl_FragCoord.xy / uScreen - 0.5); }
`;

/** Sun, shade, cast shadows and cloud shadows, for pixel or vertex code. */
export const SHADE_GLSL = /* glsl */ `
uniform vec3 uSunlight, uSkylight, uBounce, uRim, uCloud;
uniform sampler2D uNoise;
uniform highp sampler2DShadow uShadowMap;
uniform highp mat4 uShadowMatrix;
uniform float uShadowTexel;
/** 1 in the sun, 0 in a cast shadow. Four hardware-filtered samples. */
float castLight(vec3 world, vec3 n) {
  highp vec4 p = uShadowMatrix * vec4(world + n * 0.055, 1.0);
  vec2 border = abs(p.xy - 0.5);
  float inside = 1.0 - smoothstep(0.43, 0.495, max(border.x, border.y));
  if (inside <= 0.0 || p.z >= 1.0) return 1.0;
  float t = uShadowTexel * 0.85;
  p.z -= 0.0012;
  float lit = texture(uShadowMap, vec3(p.xy + vec2(-0.4, -1.0) * t, p.z))
    + texture(uShadowMap, vec3(p.xy + vec2(1.0, -0.4) * t, p.z))
    + texture(uShadowMap, vec3(p.xy + vec2(0.4, 1.0) * t, p.z))
    + texture(uShadowMap, vec3(p.xy + vec2(-1.0, 0.4) * t, p.z));
  return mix(1.0, smoothstep(0.12, 0.88, lit * 0.25), inside);
}
/** Slow cloud shadows with a soft painted edge. */
float cloudLight(vec2 ground) {
  float n = texture2D(uNoise, ground * 0.0052 + uCloud.xy).r;
  return 1.0 - uCloud.z * smoothstep(0.44, 0.56, n);
}
/** Painted light for one surface. n and v are unit vectors in the world. */
vec3 toonLight(vec3 albedo, vec3 n, vec3 v, float sun, float gloss, float rim, float weathered) {
  float facing = dot(n, uSun);
  // Two painted steps with narrow soft edges, both cut by cast shadows.
  float first = smoothstep(-0.02, 0.07, facing);
  float second = smoothstep(0.40, 0.52, facing);
  float lit = min(first, sun);
  vec3 shade = mix(uBounce, uSkylight, smoothstep(-0.7, 0.8, n.y));
  // Kits, balls and gifts keep their own color in the shade, with some warmth
  // of the sun; scenery takes the sky's color.
  const vec3 LUMA = vec3(0.3, 0.5, 0.2);
  float fill = dot(shade, LUMA) * 1.26;
  shade = mix(fill * mix(vec3(1.0), uSunlight / dot(uSunlight, LUMA), 0.45), shade, 0.35 + 0.65 * weathered);
  vec3 light = mix(shade, uSunlight * mix(0.84, 1.0, second) + shade * 0.12, lit);
  vec3 c = albedo * light;
  // Painters mix sky color into the shade instead of only darkening it.
  c = mix(c, uSkylight * (dot(albedo, vec3(0.25, 0.6, 0.15)) * 0.9 + 0.03), 0.34 * weathered * weathered * (1.0 - lit));
#ifndef MATT
  // A crisp highlight. Its size and strength follow the gloss.
  float glint = max(0.0, dot(n, normalize(uSun + v)));
  glint = pow(glint, mix(18.0, 140.0, gloss));
  c += uSunlight * smoothstep(0.42, 0.56, glint) * gloss * lit * 0.55;
  // Edge light on the side of the sun, a hint of sky on the other side.
  float edge = 1.0 - max(0.0, dot(n, v));
  float side = smoothstep(-0.1, 0.5, facing + 0.25 * n.y);
  // Wider when the viewer looks toward the sun, so backlit figures stand out.
  float back = 0.5 - 0.5 * dot(v, uSun);
  float line = smoothstep(0.62 - back * 0.3, 0.74 - back * 0.24, edge);
  c += (albedo * 0.7 + 0.14) * rim
    * (uRim * side * line * mix(0.6, 1.0, sun)
      + uSkylight * (1.0 - side) * edge * edge * 0.45);
#endif
  return c;
}
`;

/** Light for pixel code, with frost and rain. */
export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uSun, uAirMood, uFogColor;
${SHADE_GLSL}
/** A painted patch: x is 1 inside, y is 1 on a thin band just outside.
 * The edge stays about one pixel wide, so it is crisp near and calm far away. */
vec2 painted(float field, float level) {
  float soft = fwidth(field) * 0.9 + 0.0015;
  return vec2(
    smoothstep(level - soft, level + soft, field),
    smoothstep(level - 0.034 - soft, level - 0.03 + soft, field));
}
/** Frost settles on what faces up, in soft patches. */
vec3 frosted(vec3 albedo, vec3 n, vec2 ground, float weathered) {
  float amount = uAirMood.y * weathered;
  if (weathered <= 0.0 || amount <= 0.0) return albedo;
  float patches = texture2D(uNoise, ground * 0.017).r * 0.8 + texture2D(uNoise, ground * 0.043).g * 0.2;
  // A thin even dusting, and drifts with a painted edge.
  vec2 drift = painted(patches, 0.628);
  float up = smoothstep(0.5, 0.95, n.y) * amount;
  albedo *= 1.0 - 0.16 * up * (drift.y - drift.x);
  return mix(albedo, vec3(0.66, 0.83, 1.0), up * (0.05 + 0.6 * drift.x));
}
/** Rain leaves a film that mirrors the bright horizon at flat angles. */
vec3 wetShine(vec3 n, vec3 v, vec2 ground, float sun, float weathered) {
  float amount = uAirMood.x * weathered;
  if (weathered <= 0.0 || amount <= 0.0) return vec3(0.0);
  float flat_ = 1.0 - max(0.0, dot(n, v));
  float depth = texture2D(uNoise, ground * vec2(0.026, 0.043)).r * 0.88
    + texture2D(uNoise, ground * vec2(0.031, 0.067)).g * 0.12;
  vec2 pool = painted(depth, 0.645);
  float mirror = flat_ * flat_ * (0.12 + 0.95 * pool.x - 0.1 * (pool.y - pool.x)) * max(0.0, n.y);
  return uFogColor * mirror * amount * (0.55 + 0.45 * sun);
}
`;

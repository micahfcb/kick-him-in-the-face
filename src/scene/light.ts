import * as T from "three";
import type { Mood } from "./mood.ts";

/** The values that every shader shares. There is one object per page, and all
 * materials point at it, so a new venue or a gust of wind is set once.
 * world.ts and scene.ts write it; views only read it. */
export const lightUniforms = {
  uSun: { value: new T.Vector3(0, 1, 0) },
  uSunlight: { value: new T.Color(1, 1, 1) },
  uSkylight: { value: new T.Color(0.6, 0.6, 0.6) },
  uBounce: { value: new T.Color(0.3, 0.3, 0.3) },
  uRim: { value: new T.Color(1, 1, 1) },
  uInk: { value: new T.Color("#13233f") },
  uFogColor: { value: new T.Color(1, 1, 1) },
  uFogSunward: { value: new T.Color(1, 1, 1) },
  /** Start, 1 / half distance, 1 / top. */
  uFog: { value: new T.Vector3(60, 1 / 200, 1 / 60) },
  /** Exposure, saturation, contrast, vignette. */
  uGrade: { value: new T.Vector4(1, 1, 1, 0) },
  uGradeShadows: { value: new T.Color(0, 0, 0) },
  /** Wind direction x and z times strength, then the gust clock in seconds. */
  uWind: { value: new T.Vector3(0.6, 0.3, 0) },
  /** Cloud shadow drift x and z, then strength. */
  uCloud: { value: new T.Vector3(0, 0, 0) },
  /** Wet, frost, veil toward the sun. */
  uAirMood: { value: new T.Vector3() },
  /** Seconds. It stands still while paused. */
  uTime: { value: 0 },
  /** Size of the 3D picture in its own pixels. */
  uScreen: { value: new T.Vector2(1, 1) },
  /** 1 while the glow pass reads the alpha channel, 0 on the direct path. */
  uGlowPass: { value: 1 },
  uNoise: { value: null as T.Texture | null },
  uShadowMap: { value: null as T.Texture | null },
  uShadowMatrix: { value: new T.Matrix4() },
  /** 1 / map size. */
  uShadowTexel: { value: 1 / 1024 },
};

export function applyMood(mood: Mood) {
  const u = lightUniforms;
  u.uSun.value.copy(mood.sun);
  u.uSunlight.value.copy(mood.sunlight);
  u.uSkylight.value.copy(mood.skylight);
  u.uBounce.value.copy(mood.bounce);
  u.uRim.value.copy(mood.rim);
  u.uInk.value.copy(mood.ink);
  u.uFogColor.value.copy(mood.fog.color);
  u.uFogSunward.value.copy(mood.fog.sunward);
  u.uFog.value.set(mood.fog.start, 1 / mood.fog.half, 1 / mood.fog.top);
  const { exposure, saturation, contrast, vignette, shadows } = mood.grade;
  u.uGrade.value.set(exposure, saturation, contrast, vignette);
  u.uGradeShadows.value.copy(shadows);
  u.uCloud.value.z = mood.cloudShadow;
  u.uAirMood.value.set(mood.wet, mood.frost, mood.veil);
}

/** Move the wind and the cloud shadows. With reduced motion both stand still. */
export function blow(mood: Mood, dt: number, reduce: boolean) {
  const u = lightUniforms;
  const step = Math.min(0.1, Math.max(0, dt));
  u.uTime.value += step;
  const strength = reduce ? 0 : mood.wind;
  u.uWind.value.x = 0.86 * strength;
  u.uWind.value.y = 0.5 * strength;
  if (reduce) return;
  u.uWind.value.z += step * (0.6 + mood.wind);
  u.uCloud.value.x += step * 0.011 * (0.5 + mood.wind);
  u.uCloud.value.y += step * 0.006 * (0.5 + mood.wind);
}

/** Two soft, endlessly repeating noise fields in one small texture:
 * red is broad, green is fine. */
export function noiseTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, s: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const field = (x: number, y: number, cells: number, s: number) => {
    const u = (x / size) * cells,
      v = (y / size) * cells,
      i = Math.floor(u),
      j = Math.floor(v);
    const fx = T.MathUtils.smoothstep(u - i, 0, 1),
      fy = T.MathUtils.smoothstep(v - j, 0, 1);
    const at = (a: number, b: number) => hash(a % cells, b % cells, s);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(i, j), at(i + 1, j), fx),
      T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), fx),
      fy,
    );
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const broad = field(x, y, 4, 1) * 0.65 + field(x, y, 8, 2) * 0.35,
        fine = field(x, y, 16, 3) * 0.6 + field(x, y, 32, 4) * 0.4;
      data.set([broad * 255, fine * 255, 0, 255], (y * size + x) * 4);
    }
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

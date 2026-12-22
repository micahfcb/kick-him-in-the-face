import * as T from "three";
import type { Frame } from "./frame.ts";
import type { Mood } from "./mood.ts";
import { unlit, type UnlitOptions } from "./toon.ts";

/** Quads with a random home in a box. The shader moves them and wraps the box
 * around the view, so falling rain costs no work per frame on the CPU. */
function scatter(count: number) {
  let seed = 77003 + count;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const position = new Float32Array(count * 12),
    home = new Float32Array(count * 16),
    index = new Uint16Array(count * 6);
  for (let i = 0; i < count; i++) {
    const h = [rand(), rand(), rand(), rand()];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], k) => {
      position.set([x!, y!, 0], i * 12 + k * 3);
      home.set(h, i * 16 + k * 4);
    });
    index.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("home", new T.BufferAttribute(home, 4));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

const WRAP = /* glsl */ `
  attribute vec4 home;
  uniform vec3 uCenter;
  varying vec3 vDrop;
  /** The copy of a moving point that lies in the box around the view. */
  vec3 wrapped(vec3 p, vec3 box) { return uCenter + mod(p - uCenter + box * 0.5, box) - box * 0.5; }
`;

/** Rain, splashes, snow and evening dust around the camera. */
export function weatherView(scene: T.Scene) {
  const uCenter = { value: new T.Vector3() };
  const add = (name: string, count: number, options: UnlitOptions & { place: string; surface: string; uniforms?: Record<string, T.IUniform> }) => {
    const { place, surface, uniforms, ...look } = options;
    const mesh = new T.Mesh(scatter(count), unlit({
      transparent: true,
      side: T.DoubleSide,
      ...look,
      hooks: {
        uniforms: { uCenter, ...uniforms },
        vertexHead: `${WRAP}${uniforms ? "uniform vec4 uFlake;" : ""}`,
        place,
        surfaceHead: "varying vec3 vDrop;",
        surface,
      },
    }));
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    return { mesh, count };
  };
  const rain = add("rain", 520, {
    color: "#dff0ff",
    place: /* glsl */ `
      float speed = 25.0 + 9.0 * home.w;
      vec3 fall = vec3(uWind.x * 5.0, -speed, uWind.y * 5.0);
      vec3 drop = wrapped(home.xyz * vec3(46.0, 26.0, 46.0) + fall * mod(uTime, 460.0), vec3(46.0, 26.0, 46.0));
      vec3 eye = drop - cameraPosition, run = normalize(fall);
      vec3 across = normalize(cross(run, eye));
      float far = length(eye);
      world.xyz = drop + run * position.y * (0.5 + 0.35 * home.w) + across * position.x * (0.008 + 0.0011 * far);
      // Fade drops that end below the ground or pass right at the lens.
      vDrop = vec3(position.x, position.y, (0.2 + 0.24 * home.w) * smoothstep(3.0, 8.0, far)
        * step(turfHeight(drop.xz), drop.y));`,
    surface: "alpha = vDrop.z * (0.5 - 0.5 * vDrop.y) * (1.0 - 0.6 * abs(vDrop.x));",
  });
  const splashes = add("splashes", 170, {
    color: "#e6f5ff",
    place: /* glsl */ `
      // Each splash lives a third of a second, then lands somewhere else.
      float clock = mod(uTime, 460.0) * (2.2 + home.w) + home.y * 7.0, turn = floor(clock), age = fract(clock);
      vec2 spot = fract(home.xz + vec2(0.7548, 0.5698) * turn);
      vec3 at = wrapped(vec3(spot.x * 40.0, 0.0, spot.y * 40.0), vec3(40.0, 1e4, 40.0));
      float ring = step(0.4, home.w), size = 0.06 + 0.2 * age;
      vec3 eye = normalize(vec3(cameraPosition.x - at.x, 0.0, cameraPosition.z - at.z));
      vec3 flat_ = vec3(position.x, 0.0, position.y) * size * 1.25;
      // The other kind is a small crown of water that stands up.
      vec3 crown = vec3(eye.z, 0.0, -eye.x) * position.x * (0.05 + 0.08 * age) + vec3(0.0, position.y * 0.09 + 0.05 + 0.2 * sin(age * 3.1416), 0.0);
      world.xyz = vec3(at.x, turfHeight(at.xz) + 0.05, at.z) + mix(crown, flat_, ring);
      vDrop = vec3(position.xy, (1.0 - age) * (ring > 0.5 ? 0.45 : -0.8));`,
    surface: /* glsl */ `
      float r = length(vDrop.xy);
      // Three drops that jump out of the splash.
      float drops = min(length(vDrop.xy - vec2(0.0, 0.5)), length(vec2(abs(vDrop.x) - 0.62, vDrop.y + 0.05)));
      alpha = vDrop.z > 0.0 ? vDrop.z * smoothstep(0.22, 0.05, abs(r - 0.76)) : -vDrop.z * smoothstep(0.3, 0.16, drops);`,
  });
  /** Snow and dust share a program: speed, sway, size, strength. */
  const flakes = (name: string, count: number, color: string, flake: T.Vector4, more: UnlitOptions = {}) =>
    add(name, count, {
      color,
      ...more,
      uniforms: { uFlake: { value: flake } },
      place: /* glsl */ `
        float t = mod(uTime, 900.0);
        vec3 box = vec3(44.0, 20.0, 44.0);
        vec3 p = home.xyz * box + vec3(uWind.x * 1.8 * t, -uFlake.x * (0.7 + 0.6 * home.w) * t, uWind.y * 1.8 * t);
        p.xz += uFlake.y * vec2(sin(t * (0.5 + home.w) + home.x * 40.0), cos(t * (0.4 + home.w) + home.z * 40.0));
        p = wrapped(p, box);
        vec3 eye = p - cameraPosition;
        float far = length(eye);
        vec3 right = normalize(vec3(eye.z, 0.0, -eye.x)), up = normalize(cross(eye, right));
        // Never smaller than a pixel or two, so that far flakes do not flicker.
        float size = max(uFlake.z * (0.55 + 0.9 * home.w * home.w), 0.0019 * far);
        world.xyz = p + (right * position.x + up * position.y) * size;
        float lift = p.y - turfHeight(p.xz);
        vDrop = vec3(position.xy, uFlake.w * smoothstep(0.0, 0.5, lift) * smoothstep(2.5, 7.0, far)
          * (0.55 + 0.45 * sin(home.y * 60.0 + t * 1.7)));`,
      surface: "alpha = vDrop.z * smoothstep(1.0, 0.45, length(vDrop.xy));",
    });
  const snow = flakes("snow", 620, "#ffffff", new T.Vector4(1.7, 0.7, 0.075, 1.25));
  const dust = flakes("dust", 150, "#ffd694", new T.Vector4(-0.12, 1.1, 0.045, 0.85), { glows: 0.35 });
  const shown: Record<Mood["weather"], { mesh: T.Mesh<T.BufferGeometry>; count: number }[]> = {
    clear: [],
    rain: [rain, splashes],
    snow: [snow],
    sunset: [dust],
  };
  const all = [rain, splashes, snow, dust];
  return {
    draw({ camera, reduce, detail, mood }: Frame) {
      const now = shown[mood.weather];
      for (const layer of all) {
        layer.mesh.visible = !reduce && now.includes(layer);
        if (layer.mesh.visible)
          layer.mesh.geometry.setDrawRange(0, Math.round(layer.count * (0.3 + 0.7 * detail.density)) * 6);
      }
      // The box sits in front of the camera, where drops can be seen.
      const { elements } = camera.matrixWorld;
      const length = Math.hypot(elements[8]!, elements[10]!) || 1;
      uCenter.value.set(
        camera.position.x - (elements[8]! / length) * 20,
        camera.position.y + 3.5,
        camera.position.z - (elements[10]! / length) * 20,
      );
    },
    dispose() {
      for (const { mesh } of all) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
    },
  };
}

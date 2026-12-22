import * as T from "three";
import { FINISH_GLSL } from "./scene/glsl.ts";
import { lightUniforms } from "./scene/light.ts";
import { toon, unlit } from "./scene/toon.ts";
import type { Mood } from "./scene/mood.ts";
import { CLOUDS, cloudSheet, cloudTile } from "./scene/venue-clouds.ts";
import { horizonLine } from "./scene/venue-horizon.ts";
import { Sculptor } from "./scene/venue-kit.ts";

const DOME = 345;

/** A camera-centered sky: a painted dome with thin high clouds, two layers of
 * cumulus with their own winds, the far horizon, birds and balloons. */
export function createSky(scene: T.Scene) {
  const root = new T.Group();
  root.name = "atmosphere";
  root.renderOrder = -10000;
  /** The sky's own clock. It stops while paused and with reduced motion. */
  const uAir = { value: 0 };
  const uVeil = { value: 0 };
  const domeMaterial = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      ...lightUniforms,
      uAir,
      uVeil,
      zenith: { value: new T.Color() },
      middle: { value: new T.Color() },
      horizon: { value: new T.Color() },
      halo: { value: new T.Color() },
      wisp: { value: new T.Color() },
    },
    vertexShader: /* glsl */ `varying vec3 direction;
      varying vec4 vAir;
      void main() {
        direction = position;
        vAir = vec4(0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec3 direction;
      uniform vec3 zenith, middle, horizon, halo, wisp, uSun, uFogColor, uFogSunward;
      uniform float uAir, uVeil;
      uniform sampler2D uNoise;
      ${FINISH_GLSL}
      void main() {
        vec3 ray = normalize(direction);
        float toward = max(0.0, dot(ray, uSun));
        float near = toward * toward;
        near *= near;
        vec3 low = mix(horizon, uFogSunward, near * 0.6);
        vec3 sky = mix(low, middle, smoothstep(0.02, 0.24, ray.y));
        sky = mix(sky, zenith, smoothstep(0.14, 0.62, ray.y));
        // Thin ice clouds, drawn out by high winds.
        vec2 up = ray.xz / (ray.y + 0.16);
        up = mat2(0.86, 0.5, -0.5, 0.86) * up;
        float bend = texture2D(uNoise, up * vec2(0.11, 0.09) + uAir * 0.0007).r;
        float thin = texture2D(uNoise, up * vec2(0.05, 0.11) + bend * 0.22 + uAir * vec2(0.0011, 0.0)).r
          * 0.7 + texture2D(uNoise, up * vec2(0.09, 0.24) + bend * 0.3).g * 0.3;
        thin = smoothstep(0.5, 0.8, thin) * smoothstep(0.08, 0.3, ray.y);
        sky = mix(sky, mix(wisp, halo, near * 0.7), thin * uVeil);
        // The horizon ends in the same haze that covers the far city.
        sky = mix(mix(uFogColor, uFogSunward, near), sky, smoothstep(-0.03, 0.07, ray.y));
        float disc = smoothstep(0.9979, 0.9986, toward);
        float glow = near * near * toward * 0.16 + pow(toward, 40.0) * 0.26 + pow(toward, 260.0) * 0.5;
        sky = mix(sky, halo, min(1.0, glow)) + halo * disc * 0.6;
        gl_FragColor = vec4(finish(sky), shine(disc + pow(toward, 220.0) * 0.6));
      }`,
  });
  // The turf covers everything lower than a little below the horizon.
  const dome = new T.Mesh(new T.SphereGeometry(DOME, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), domeMaterial);
  dome.name = "sky-dome";
  dome.renderOrder = -1004;
  dome.frustumCulled = false;
  root.add(dome);

  const sheet = cloudSheet();
  const cloudColors = {
    cloudLit: { value: new T.Color() },
    cloudBody: { value: new T.Color() },
    cloudShade: { value: new T.Color() },
    cloudAir: { value: new T.Color() },
    cloudRim: { value: new T.Color() },
  };
  const cloudMaterial = unlit({
    transparent: true,
    haze: false,
    depthWrite: false,
    depthTest: false,
    hooks: {
      uniforms: { ...cloudColors, uSheet: { value: sheet } },
      vertexHead: "attribute vec4 puff; varying vec4 vPuff; varying vec4 vLight;",
      place: /* glsl */ `
        vPuff = puff;
        // The sun as this cloud sees it: right, up, toward the viewer.
        vec3 out_ = normalize(world.xyz - cameraPosition);
        vec3 right = normalize(vec3(-out_.z, 0.0, out_.x));
        vLight = vec4(dot(uSun, right), uSun.y, -dot(uSun, out_), max(0.0, dot(uSun, out_)));`,
      surfaceHead: /* glsl */ `
        varying vec4 vPuff;
        varying vec4 vLight;
        uniform sampler2D uSheet;
        uniform vec3 cloudLit, cloudBody, cloudShade, cloudAir, cloudRim;`,
      surface: /* glsl */ `
        vec4 puff = texture2D(uSheet, vPuff.xy);
        vec3 n = vec3(puff.xy * 2.0 - 1.0, 0.0);
        n.x *= sign(vPuff.w);
        n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
        float facing = dot(normalize(n), normalize(vec3(vLight.xy + vec2(0.0, 0.25), vLight.z * 0.6)));
        // Three painted tones, darker toward the flat underside.
        float low = 1.0 - smoothstep(0.1, 0.5, abs(vPuff.w) - 1.0);
        facing -= low * 0.55;
        albedo = mix(cloudShade, cloudBody, smoothstep(-0.38, -0.12, facing));
        albedo = mix(albedo, cloudLit, smoothstep(0.12, 0.42, facing));
        // Light shines through the thin edge next to the sun.
        float rim = (1.0 - puff.b) * (1.0 - low) * smoothstep(-0.2, 0.5, facing + vLight.w);
        albedo = mix(albedo, cloudRim, rim * (0.4 + 0.6 * vLight.w * vLight.w));
        albedo = mix(albedo, cloudAir, vPuff.z + 0.22 * low);
        alpha = puff.a;`,
    },
  });
  // Blended, yet drawn in order before everything solid: the city covers them.
  cloudMaterial.transparent = false;
  const layers = ["distant-clouds", "wind-clouds"].map((name, i) => {
    const mesh = new T.Mesh(new T.BufferGeometry(), cloudMaterial);
    mesh.name = name;
    mesh.renderOrder = -1003 + i * 2;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });
  const landMaterial = unlit({ vertexColors: true, haze: false, depthTest: false, depthWrite: false, side: T.DoubleSide });
  const land = new T.Mesh(new T.BufferGeometry(), landMaterial);
  land.name = "far-horizon";
  land.renderOrder = -1002;
  land.frustumCulled = false;
  root.add(land);

  // A small flock, so far away that only the wings read.
  const birdMaterial = unlit({
    color: "#33486f",
    side: T.DoubleSide,
    haze: false,
    hooks: {
      uniforms: { uAir },
      vertexHead: "attribute vec4 bird; uniform float uAir;",
      vertex: /* glsl */ `
        float t = uAir * 0.045 + bird.x * 0.05, beat = uAir * (5.0 + bird.z) + bird.z * 9.0;
        // Glide now and then.
        float flap = sin(beat) * (0.35 + 0.65 * step(0.2, sin(uAir * 0.5 + bird.z * 6.0)));
        vec3 wing = position;
        wing.y += abs(position.x) * flap * 0.55;
        float a = t + bird.w;
        vec3 heading = vec3(cos(a), 0.0, sin(a)), side = vec3(-heading.z, 0.0, heading.x);
        vec3 middle = vec3(sin(a) * 190.0, 52.0 + bird.y, -cos(a) * 190.0) + side * bird.x * 4.0;
        transformed = middle + side * wing.x + heading * wing.z + vec3(0.0, wing.y, 0.0);`,
    },
  });
  const birds = new T.Mesh(birdGeometry(), birdMaterial);
  birds.name = "birds";
  birds.frustumCulled = false;
  birds.renderOrder = -999;
  root.add(birds);
  const balloonMaterial = toon({
    gloss: 0.1,
    rim: 0.6,
    weathered: 0.4,
    hooks: {
      vertexHead: "attribute vec4 paint; varying vec3 vPaint;",
      vertex: "vPaint = paint.rgb * paint.rgb;",
      surfaceHead: "varying vec3 vPaint;",
      surface: "albedo = vPaint;",
    },
  });
  const balloons = new T.Mesh(balloonGeometry(), balloonMaterial);
  balloons.name = "balloons";
  balloons.position.y = -4;
  scene.add(root, balloons);

  function setVenue(mood: Mood, city: number) {
    const { sky, fog } = mood;
    for (const name of ["zenith", "middle", "horizon", "halo"] as const)
      domeMaterial.uniforms[name]!.value.copy(sky[name]);
    domeMaterial.uniforms.wisp!.value.copy(sky.cloudLit).lerp(sky.middle, 0.15);
    const calm = mood.weather === "clear" || mood.weather === "sunset";
    uVeil.value = mood.weather === "rain" ? 0.3 : 0.42;
    for (const name of ["cloudLit", "cloudBody", "cloudShade"] as const)
      cloudColors[name].value.copy(sky[name]);
    cloudColors.cloudAir.value.copy(sky.horizon).lerp(fog.color, 0.4);
    cloudColors.cloudRim.value.copy(sky.halo).lerp(mood.rim, 0.2).multiplyScalar(1.06);
    birds.visible = calm;
    balloons.visible = calm;
    balloons.rotation.y = city * 0.4;
    let seed = (city + 31) * 7933;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
    layers.forEach((mesh, layer) => {
      const position: number[] = [],
        puff: number[] = [],
        index: number[] = [];
      const wet = mood.weather === "rain";
      const count = layer === 0 ? 17 : wet ? 13 : 9;
      for (let c = 0; c < count; c++) {
        const angle = ((c + 0.15 + rand() * 0.6) / count) * Math.PI * 2;
        // Heights are angles above the horizon, so nothing crowds the zenith.
        const foot = layer === 0 ? 0.03 + rand() * 0.05 : (c % 2 ? 0.105 : 0.2) + rand() * (wet ? 0.09 : 0.07);
        const wide = layer === 0 ? 0.13 + rand() * 0.1 : 0.21 + rand() * 0.13;
        const tall = wide * (layer === 0 ? 0.36 : 0.5 + rand() * 0.12);
        const r = layer === 0 ? DOME - 20 : DOME - 45;
        const flip = rand() < 0.5;
        const [u0, v0, u1, v1] = cloudTile(Math.floor(rand() * CLOUDS), flip);
        const first = position.length / 3;
        for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
          const a = angle + x * wide, h = foot + y * tall * 1.35;
          position.push(Math.sin(a) * Math.cos(h) * r, Math.sin(h) * r, -Math.cos(a) * Math.cos(h) * r);
          // Sheet place, share of haze, then height in the cloud with the flip as sign.
          puff.push(x < 0 ? u0 : u1, y ? v1 : v0, layer === 0 ? 0.42 : 0.04, (1 + y) * (flip ? -1 : 1));
        }
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
      geometry.setAttribute("puff", new T.Float32BufferAttribute(puff, 4));
      geometry.setIndex(index);
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      mesh.rotation.y = city * 0.73;
    });
    land.geometry.dispose();
    land.geometry = horizonLine(city, mood);
  }

  function update(camera: T.Camera, dt: number, reducedMotion: boolean) {
    root.position.copy(camera.position);
    // Clamp delayed frames, and stop ambient wind for reduced motion or pause.
    const step = reducedMotion || !Number.isFinite(dt) ? 0 : Math.min(0.1, Math.max(0, dt));
    uAir.value += step;
    layers[0]!.rotation.y += step * 0.0022;
    layers[1]!.rotation.y += step * 0.006;
    balloons.rotation.y -= step * 0.0016;
    balloons.position.y = -4 + Math.sin(uAir.value * 0.21) * 1.6;
  }

  function dispose() {
    scene.remove(root, balloons);
    sheet.dispose();
    for (const m of [domeMaterial, cloudMaterial, landMaterial, birdMaterial, balloonMaterial]) m.dispose();
    for (const mesh of [dome, land, birds, balloons, ...layers]) mesh.geometry.dispose();
  }
  return { setVenue, update, dispose };
}

function birdGeometry() {
  const position: number[] = [], bird: number[] = [];
  const flock = [[0, 0], [-1, -0.6], [1, -0.8], [-2, -1.6], [2, -1.5], [-3.1, -2], [3.2, -2.8]];
  for (const [k, phase] of [0.25, 3.6].entries())
    for (const [x, y] of flock.slice(k)) {
      const wing: [number, number, number][] = [
        [0, 0, 0.55], [0, -0.05, -0.55], [1.5, 0.35, 0.25], [0, -0.05, -0.55], [1.5, 0.05, -0.35], [1.5, 0.35, 0.25],
        [1.5, 0.35, 0.25], [1.5, 0.05, -0.35], [3.4, 0, -0.9],
      ];
      for (const s of [-1, 1])
        for (const [a, b, c] of wing) {
          position.push(a * s, b, c);
          bird.push(x! + (k ? 6 : 0), y! * 1.6 - k * 14, Math.abs(Math.sin(x! * 7 + k)), phase - Math.abs(x!) * 0.012);
        }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("bird", new T.Float32BufferAttribute(bird, 4));
  return g;
}

/** Hot-air balloons: round and bright, nothing like the hazard planes. */
function balloonGeometry() {
  const s = new Sculptor();
  const looks = [["#f2694e", "#fff1d6"], ["#ffc648", "#3f8fd0"], ["#4fb8a8", "#fff1d6"]] as const;
  [[0.5, 205, 74, 1.15], [-0.78, 222, 60, 0.95], [2.7, 214, 70, 1.1]].forEach(([a, r, y, size], i) => {
    const [main, second] = looks[i]!;
    s.at(Math.sin(a!) * r!, y!, -Math.cos(a!) * r!, a!, size!, () => {
      const gores = 12;
      const profile = [[-7.6, 1.1], [-5.5, 2.7], [-2.6, 5], [0.6, 6.4], [3.6, 6.3], [6, 4.8], [7.4, 2.4], [7.9, 0.05]] as const;
      for (let g = 0; g < gores; g++)
        for (let j = 0; j + 1 < profile.length; j++) {
          const [y0, r0] = profile[j]!, [y1, r1] = profile[j + 1]!;
          const p = (k: number, h: number, w: number): [number, number, number] => {
            const t = ((g + k) / gores) * Math.PI * 2;
            return [Math.sin(t) * w, h, Math.cos(t) * w];
          };
          const lean = (r0 - r1) / (y1 - y0);
          const n = (k: number): [number, number, number] => {
            const t = ((g + k) / gores) * Math.PI * 2;
            return [Math.sin(t), lean, Math.cos(t)];
          };
          s.quad([p(0, y0, r0), p(1, y0, r0), p(1, y1, r1), p(0, y1, r1)], j === 3 ? second : g % 2 ? main : i === 1 ? second : "#fff1d6",
            { normals: [n(0), n(1), n(1), n(0)] });
        }
      s.box(0, -12.4, 0, 2.2, 1.9, 2.2, "#a8683f", { cut: 0.4 });
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
        s.tube([[x * 0.95, -10.6, z * 0.95], [x * 0.8, -7.5, z * 0.8]], 0.08, "#5b4334", 3);
    });
  });
  const slices = s.finish().filter((g) => g !== null);
  // One draw for all balloons.
  const merged = new T.BufferGeometry();
  const sizes = { position: 3, normal: 4, paint: 4 } as const;
  for (const name of ["position", "normal", "paint"] as const) {
    const all = slices.flatMap((g) => Array.from(g.getAttribute(name).array));
    merged.setAttribute(name, name === "position" ? new T.Float32BufferAttribute(all, 3)
      : name === "normal" ? new T.BufferAttribute(new Int8Array(all), sizes[name], true)
      : new T.BufferAttribute(new Uint8Array(all), sizes[name], true));
  }
  let offset = 0;
  const index: number[] = [];
  for (const g of slices) {
    for (const v of g.index!.array) index.push(v + offset);
    offset += g.getAttribute("position").count;
    g.dispose();
  }
  merged.setIndex(index);
  return merged;
}

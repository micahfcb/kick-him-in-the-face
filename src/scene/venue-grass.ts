import * as T from "three";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import { PITCH_GLSL, TURF_EDGE, type pitchLook } from "./pitch.ts";
import { toon } from "./toon.ts";

const CELL = 4,
  BLADES = 400,
  NEAR = 13,
  REACH = 42;
/** From these distances on a cell draws only the share of blades that is
 * still visible there; see `last` in the shader. */
const LEVELS = [0, 21, 33].map((from) => ({
  from,
  share: Math.min(1, ((REACH - from) / (REACH - NEAR)) ** 2),
}));

/** Blades of one patch, most lasting first. */
function patch() {
  let seed = 4711;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const root = new Float32Array(BLADES * 9),
    blade = new Float32Array(BLADES * 12),
    lean = new Float32Array(BLADES * 6);
  for (let i = 0; i < BLADES; i++) {
    const x = (rand() - 0.5) * CELL,
      z = (rand() - 0.5) * CELL;
    const tall = 0.55 + 0.45 * rand() + (rand() < 0.08 ? 0.2 : 0),
      a = rand() * Math.PI * 2,
      bend = 0.25 + rand() * 0.5;
    for (let k = 0; k < 3; k++) {
      root.set([x, 0, z], i * 9 + k * 3);
      blade.set([i / BLADES, k === 2 ? 1 : 0, k === 0 ? -1 : k === 1 ? 1 : 0, tall], i * 12 + k * 4);
      lean.set([Math.cos(a) * bend, Math.sin(a) * bend], i * 6 + k * 2);
    }
  }
  return {
    position: new T.BufferAttribute(root, 3),
    blade: new T.BufferAttribute(blade, 4),
    lean: new T.BufferAttribute(lean, 2),
  };
}

/** Short blades around the camera. They are painted right after the turf and
 * before everything else, without depth, so they can never cover a boot, a
 * ball, a ring or a trap. Far blades shrink into the turf one by one. */
export function grassView(scene: T.Object3D, look: ReturnType<typeof pitchLook>) {
  const shape = patch();
  const uGrass = { value: new T.Vector3(NEAR, REACH, 1) };
  const material = toon({
    gloss: 0,
    rim: 0,
    side: T.DoubleSide,
    depthWrite: false,
    perCorner: true,
    hooks: {
      uniforms: { ...look.colors, uGrass },
      vertexHead: /* glsl */ `
        attribute vec4 blade;
        attribute vec2 lean;
        uniform vec3 uGrass;
        ${PITCH_GLSL}`,
      place: /* glsl */ `
        vec2 p = world.xz;
        vec3 away = vec3(p.x - cameraPosition.x, 0.0, p.y - cameraPosition.z);
        float far = length(away);
        // Each blade has its own distance at which it sinks into the turf.
        float last = mix(uGrass.y, uGrass.x, min(1.0, sqrt(blade.x / uGrass.z)));
        float grown = clamp((last - far) / (last * 0.3), 0.0, 1.0)
          * step(blade.x, uGrass.z) * step(length(p), ${(TURF_EDGE - 1.5).toFixed(1)});
        vec2 noise = vec2(textureLod(uNoise, p * 0.021, 0.0).r, textureLod(uNoise, p * 0.083, 0.0).g);
        float tall = 0.29 * blade.w * grown * (0.7 + 0.6 * noise.y);
        float line = pitchLines(p, vec2(0.03));
        float swept = sweptAt(p);
        // Cut short beside the paint, so that the lines stay crisp.
        tall *= 1.0 - 0.5 * swept;
        float lift = turfHeight(p);
        // Only the tips look out of the water and of the snow.
        float wet = uAirMood.x * (1.0 - uAirMood.y);
        float pool = wet * smoothstep(0.61, 0.65, poolDepth(p, lift));
        float drift = uAirMood.y * smoothstep(0.565, 0.67, driftDepth(p)) * (1.0 - swept);
        tall *= 1.0 - 0.85 * pool - 0.5 * drift;
        objectNormal = vec3(lift - turfHeight(p + vec2(0.5, 0.0)), 0.5, lift - turfHeight(p + vec2(0.0, 0.5)));
        objectNormal = objectNormal * mat3(placing);
        world.y = lift + tall * blade.y - 0.01;
        world.xz += lean * tall * blade.y;
        world.xyz += swayAt(vec3(p.x, 0.0, p.y), tall * 0.62 * blade.y);
        // Wide enough to stay a clean stroke at any distance.
        vec2 side = vec2(-away.z, away.x) / max(far, 0.1);
        world.xz += side * blade.z * grown * (0.04 + 0.0014 * far);
        vec3 paint = pitchPaint(p, vec2(0.1), noise);
        paint = mix(paint * 0.86, mix(paint * 1.17, turfTip, 0.08 + 0.2 * noise.y), blade.y * grown);
        // Frost sits on the tips.
        paint = mix(paint, vec3(0.9, 0.97, 1.0), uAirMood.y * (1.0 - swept) * blade.y * (0.2 + 0.45 * noise.y));
        paint = mix(paint, vec3(0.7, 0.8, 0.93), drift * 0.7);
        // Wet blades: dark at the root, with a pale gleam on the tip.
        paint *= 1.0 - wet * (0.22 + 0.2 * pool) * (1.0 - blade.y);
        paint = mix(paint, uFogColor, wet * blade.y * (0.08 + 0.22 * noise.y * noise.y));
        paint = mix(paint, linePaint - vec3(0.01, 0.01, 0.02), line * (0.55 + 0.4 * blade.y));
        albedo = paint;
        weathered = 0.6 * (1.0 - swept) * (1.0 - line * lineShade);`,
    },
  });
  const levels = LEVELS.map(({ share, from }, i) => {
    const geometry = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(shape))
      geometry.setAttribute(name, attribute);
    const batch = new Batch(scene, geometry, material, i ? 90 : 60, {
      name: `Grass blades ${i}`,
      renderOrder: -5 - i,
    });
    return { share, from, geometry, batch };
  });
  // Cells around the camera, farthest first: the painter's order.
  const around: { x: number; z: number; far: number }[] = [];
  const reach = Math.ceil(REACH / CELL) + 1;
  for (let x = -reach; x <= reach; x++)
    for (let z = -reach; z <= reach; z++)
      around.push({ x, z, far: Math.hypot(x, z) * CELL });
  around.sort((a, b) => b.far - a.far);
  const matrix = new T.Matrix4(),
    ball = new T.Sphere(new T.Vector3(), CELL * 0.75 + 0.3);
  const turns = [0, 1, 2, 3].map((k) => new T.Matrix4().makeRotationY((k * Math.PI) / 2));
  return {
    draw({ camera, frustum, detail }: Frame) {
      const { x: eyeX, z: eyeZ } = camera.position;
      // Fewer blades on slow devices, but always enough to read as grass.
      const thick = Math.pow(detail.density, 0.55);
      uGrass.value.z = thick;
      for (const level of levels) {
        level.geometry.setDrawRange(0, Math.ceil(BLADES * level.share * thick) * 3);
        level.batch.begin();
      }
      const cx = Math.round(eyeX / CELL),
        cz = Math.round(eyeZ / CELL);
      for (const cell of around) {
        const ix = cx + cell.x,
          iz = cz + cell.z,
          x = ix * CELL,
          z = iz * CELL;
        const far = Math.hypot(x - eyeX, z - eyeZ) - CELL * 0.71;
        if (far > REACH || Math.hypot(x, z) > TURF_EDGE + CELL) continue;
        ball.center.set(x, 0, z);
        ball.radius = CELL * 0.71 + 1.7;
        if (!frustum.intersectsSphere(ball)) continue;
        matrix.copy(turns[((ix * 7 + iz * 13) % 4 + 4) % 4]!).setPosition(x, 0, z);
        const level = far > LEVELS[2]!.from ? 2 : far > LEVELS[1]!.from ? 1 : 0;
        levels[level]!.batch.add(matrix);
      }
      for (const level of levels) level.batch.end();
    },
    dispose() {
      for (const { batch, geometry } of levels) {
        batch.mesh.removeFromParent();
        batch.mesh.dispose();
        geometry.dispose();
      }
      material.dispose();
    },
  };
}

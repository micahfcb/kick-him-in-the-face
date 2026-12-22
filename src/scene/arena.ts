import * as T from "three";
import { ground } from "../field.ts";
import type { Frame } from "./frame.ts";
import { unlit, type UnlitOptions } from "./toon.ts";
import { seeThrough, swatch } from "./parts.ts";

const SPARKS = 64;

/** The luminous ring that closes in. */
export function arenaView(scene: T.Scene) {
  const boundary = new T.Group();
  scene.add(boundary);
  const add = (
    geometry: T.BufferGeometry,
    options: UnlitOptions,
    y: number,
    renderOrder: number,
  ) => {
    const material = unlit({ side: T.DoubleSide, glows: 0.7, onTurf: true, ...options });
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.renderOrder = renderOrder;
    // The ring surrounds the camera.
    mesh.frustumCulled = false;
    boundary.add(mesh);
    return material;
  };
  const flat = (inner: number, outer: number) =>
    new T.RingGeometry(inner, outer, 128).rotateX(-Math.PI / 2);
  const core = add(flat(0.988, 1), { color: "#8dfaff" }, 0.055, 0);
  const { vertexHead, surfaceHead } = {
    vertexHead: "varying vec3 vRing;",
    surfaceHead: "varying vec3 vRing;",
  };
  // A soft pool of light on both sides of the line.
  add(flat(0.955, 1.04), {
    color: "#21c7ff",
    opacity: 0.42,
    ...seeThrough,
    hooks: {
      vertexHead,
      vertex: "vRing = vec3(length(position.xz), 0.0, 0.0);",
      surfaceHead,
      surface: "float off = abs(vRing.x - 0.994) / 0.044; alpha *= (1.0 - off) * (1.0 - off);",
    },
  }, 0.045, 0.4);
  // The wall fades upward, with slow strokes that rise through it.
  add(new T.CylinderGeometry(1, 1, 3.4, 128, 1, true), {
    color: "#60eaff",
    opacity: 0.4,
    ...seeThrough,
    hooks: {
      vertexHead,
      vertex: "vRing = vec3(uv.x * 160.0, uv.y, uWind.z);",
      surfaceHead,
      surface: /* glsl */ `
        float up = 1.0 - vRing.y;
        float slot = floor(vRing.x), rise = fract(sin(slot * 91.7) * 437.5);
        float mark = smoothstep(0.32, 0.18, abs(fract(vRing.x) - 0.5))
          * smoothstep(0.2, 0.0, abs(vRing.y - fract(vRing.z * (0.16 + 0.12 * rise) + rise)));
        alpha *= up * up * (0.55 + 0.45 * smoothstep(0.85, 1.0, up)) + 0.4 * mark * up;`,
    },
  }, 1.7, 0.6);
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    unlit({ color: "#c5ffff", glows: 0.7 }),
    SPARKS,
  );
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const angles = Array.from({ length: SPARKS }, (_, i) => {
    const angle = (i / SPARKS) * Math.PI * 2;
    return { angle, sin: Math.sin(angle), cos: Math.cos(angle) };
  });
  const spark = new T.Object3D();
  return {
    draw({ game, hero, elapsed, reduce, show }: Frame) {
      // The results have the pitch for themselves: no light before the faces.
      boundary.visible = sparks.visible = !show;
      if (show) return;
      const { radius } = game;
      boundary.scale.set(radius, 1, radius);
      const nearEdge = radius - Math.hypot(hero.x, hero.z) < 4;
      core.color.copy(swatch(nearEdge ? "#ffda39" : "#8dfaff"));
      for (let i = 0; i < SPARKS; i++) {
        const { angle, sin, cos } = angles[i]!;
        const wobble = reduce ? 0 : Math.sin(elapsed * 2 + i * 0.7);
        const x = sin * radius,
          z = cos * radius;
        spark.position.set(
          x,
          ground(x, z) + 0.5 + (i % 4) * 0.48 + wobble * 0.17,
          z,
        );
        spark.rotation.y = angle + elapsed * 0.5;
        spark.scale.set(0.11, 0.15 + (i % 3) * 0.08, 0.11);
        spark.updateMatrix();
        sparks.setMatrixAt(i, spark.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    },
  };
}

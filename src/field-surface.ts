import * as T from "three";
import { ground } from "./field.ts";

// Ring vertices follow the same rolling turf as the physics projection.
export function conformRing(
  mesh: T.Mesh,
  cx: number,
  cz: number,
  scale = 1,
  base = 0,
  yaw = 0,
) {
  const positions = mesh.geometry.getAttribute("position");
  const source = (mesh.userData.flatVertices ??= Float32Array.from(
    positions.array,
  )) as Float32Array;
  for (let i = 0; i < positions.count; i++) {
    const x = source[i * 3]!,
      y = source[i * 3 + 1]!;
    const lx = x * scale,
      lz = -y * scale;
    positions.setZ(
      i,
      ground(
        cx + lx * Math.cos(yaw) + lz * Math.sin(yaw),
        cz - lx * Math.sin(yaw) + lz * Math.cos(yaw),
      ) - base,
    );
  }
  positions.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
}

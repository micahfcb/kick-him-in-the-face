import * as T from "three";

type Beat = {
  kind: "impact" | "kick" | "pickup";
  x: number;
  y: number;
  z: number;
  age: number;
  angle: number;
  color: T.Color;
};
/** Three batched draws, bounded storage, no textures or per-frame geometry. */
export function comicEffects(parent: T.Object3D) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? 0.42 : 1;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const stars = new T.InstancedMesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({
      color: "#ffffff",
      side: T.DoubleSide,
      depthWrite: false,
    }),
    64,
  );
  const edges = new T.InstancedMesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({
      color: "#10263f",
      side: T.DoubleSide,
      depthWrite: false,
    }),
    64,
  );
  stars.count = edges.count = 0;
  stars.frustumCulled = edges.frustumCulled = false;
  stars.renderOrder = 5;
  edges.renderOrder = 4;
  parent.add(edges, stars);
  const crescent = new T.Shape();
  for (let i = 0; i <= 16; i++) {
    const a = -1.3 + (i / 16) * 2.6;
    if (i) crescent.lineTo(Math.cos(a) * 1.4, Math.sin(a) * 1.4);
    else crescent.moveTo(Math.cos(a) * 1.4, Math.sin(a) * 1.4);
  }
  for (let i = 16; i >= 0; i--) {
    const a = -1.3 + (i / 16) * 2.6;
    const r = 1.4 - Math.sin((i / 16) * Math.PI) * 0.15;
    crescent.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  crescent.closePath();
  const swooshes = new T.InstancedMesh(
    new T.ShapeGeometry(crescent),
    new T.MeshBasicMaterial({
      color: "#fff2b2",
      side: T.DoubleSide,
      depthWrite: false,
    }),
    12,
  );
  swooshes.count = 0;
  swooshes.frustumCulled = false;
  parent.add(swooshes);
  const beats: Beat[] = [];
  const transform = new T.Object3D();
  const turn = new T.Quaternion();
  const axis = new T.Vector3(0, 0, 1);
  return {
    spawn(
      kind: Beat["kind"],
      x: number,
      y: number,
      z: number,
      angle = 0,
      color = "#ffdb57",
    ) {
      if (beats.length >= 12) beats.shift();
      beats.push({ kind, x, y, z, angle, age: 0, color: new T.Color(color) });
    },
    reset() {
      beats.length = 0;
      stars.count = edges.count = swooshes.count = 0;
    },
    draw(dt: number, camera: T.Camera, reduced: boolean) {
      if (!beats.length) return;
      let count = 0,
        swooshCount = 0;
      for (let i = beats.length - 1; i >= 0; i--) {
        const b = beats[i]!;
        b.age += Math.max(0, Math.min(dt, 0.06));
        const duration = b.kind === "impact" ? 1.25 : 0.55;
        if (b.age >= duration) {
          beats.splice(i, 1);
          continue;
        }
        const t = b.age / duration;
        if (b.kind === "kick" && !reduced) {
          transform.position.set(b.x, b.y + 0.1, b.z);
          transform.quaternion
            .copy(camera.quaternion)
            .multiply(turn.setFromAxisAngle(axis, b.angle + t * 1.65 - 0.2));
          transform.scale.setScalar(
            (0.42 + t * 0.42) * Math.min(1, (1 - t) * 3),
          );
          transform.updateMatrix();
          swooshes.setMatrixAt(swooshCount++, transform.matrix);
        }
        const points = reduced ? 1 : b.kind === "kick" ? 2 : 4;
        for (let j = 0; j < points; j++) {
          const a =
            b.angle + (j * Math.PI * 2) / points + (reduced ? 0 : t * 5);
          const orbit = reduced
            ? 0
            : b.kind === "impact"
              ? 0.7 + t * 0.3
              : t * 1.4;
          transform.position.set(
            b.x + Math.cos(a) * orbit,
            b.y +
              (reduced
                ? 0
                : b.kind === "impact"
                  ? 2.1 * Math.sin(t * Math.PI)
                  : t * 1.2) +
              Math.sin(a) * orbit * 0.25,
            b.z + Math.sin(a) * orbit,
          );
          transform.quaternion
            .copy(camera.quaternion)
            .multiply(turn.setFromAxisAngle(axis, a));
          const size =
            (b.kind === "impact" ? 0.32 : b.kind === "kick" ? 0.14 : 0.22) *
            Math.min(1, (1 - t) * 5) *
            (0.85 + Math.sin(t * Math.PI) * 0.4);
          transform.scale.setScalar(size * 1.2);
          transform.updateMatrix();
          edges.setMatrixAt(count, transform.matrix);
          transform.scale.setScalar(size);
          transform.updateMatrix();
          stars.setMatrixAt(count, transform.matrix);
          stars.setColorAt(count, b.color);
          count++;
        }
      }
      stars.count = edges.count = count;
      swooshes.count = swooshCount;
      swooshes.instanceMatrix.needsUpdate = true;
      stars.instanceMatrix.needsUpdate =
        edges.instanceMatrix.needsUpdate = true;
      if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    },
  };
}

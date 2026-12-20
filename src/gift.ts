import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** A wrapped parcel with satin ribbon, two bow loops and soft contact shadow. */
export function makeGift(index: number) {
  const group = new T.Group();
  const paper = new T.MeshStandardMaterial({
    color: ["#bd4141", "#146b77", "#daa44b"][index % 3],
    roughness: 0.4,
    metalness: 0.12,
  });
  const ribbon = new T.MeshStandardMaterial({
    color: index % 3 === 2 ? "#f4e6c3" : "#efd596",
    roughness: 0.25,
    metalness: 0.48,
  });
  const add = (
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(new RoundedBoxGeometry(0.72, 0.65, 0.68, 2, 0.04), paper, 0, 0.37, 0);
  add(new RoundedBoxGeometry(0.76, 0.12, 0.72, 2, 0.025), paper, 0, 0.68, 0);
  add(
    new RoundedBoxGeometry(0.105, 0.77, 0.735, 2, 0.018),
    ribbon,
    0,
    0.395,
    0,
  );
  add(new RoundedBoxGeometry(0.78, 0.77, 0.1, 2, 0.018), ribbon, 0, 0.395, 0);
  for (const side of [-1, 1]) {
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0, 0.77, 0),
      new T.Vector3(side * 0.24, 0.98, -0.08),
      new T.Vector3(side * 0.34, 0.83, 0.05),
      new T.Vector3(0, 0.77, 0),
    ]);
    const loop = add(
      new T.TubeGeometry(path, 20, 0.028, 5, false),
      ribbon,
      0,
      0,
      0,
    );
    loop.scale.z = 1.45;
    const tail = add(
      new RoundedBoxGeometry(0.12, 0.015, 0.3, 1, 0.006),
      ribbon,
      side * 0.14,
      0.76,
      0.14,
    );
    tail.rotation.y = side * 0.45;
    tail.rotation.x = 0.16;
  }
  add(new T.SphereGeometry(0.07, 10, 6), ribbon, 0, 0.79, 0).scale.set(
    1,
    0.65,
    1,
  );
  // Bake wrapping pieces into two material batches to keep gifts cheap on phones.
  for (const material of [paper, ribbon]) {
    const pieces = group.children.filter(
      (o) => o instanceof T.Mesh && o.material === material,
    ) as T.Mesh[];
    const geometries = pieces.map((mesh) => {
      mesh.updateMatrix();
      return (
        mesh.geometry.index
          ? mesh.geometry.toNonIndexed()
          : mesh.geometry.clone()
      ).applyMatrix4(mesh.matrix);
    });
    const merged = mergeGeometries(geometries);
    for (const mesh of pieces) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    if (merged) add(merged, material, 0, 0, 0);
  }
  const data = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const r = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5);
      data.set(
        [13, 27, 19, Math.round(Math.max(0, 1 - r) ** 2 * 130)],
        (y * 32 + x) * 4,
      );
    }
  const texture = new T.DataTexture(data, 32, 32);
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const shadow = add(
    new T.PlaneGeometry(1.7, 1.5),
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
    0.08,
    0.015,
    0.1,
  );
  shadow.name = "giftShadow";
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;
  const sparkle = add(
    new T.OctahedronGeometry(0.055),
    new T.MeshBasicMaterial({
      color: "#fff2c5",
      transparent: true,
      opacity: 0.7,
    }),
    0.22,
    0.96,
    -0.15,
  );
  sparkle.name = "giftGlint";
  return group;
}

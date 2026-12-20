import * as T from "three";
import { cel } from "./cel.ts";

type Variant = "sport" | "truck" | "van";

/** Match mutable simulation objects, since a wreck can splice any array slot. */
export function preserveVehicleSlots<Entity extends object>(
  previous: Entity[],
  next: Entity[],
  ...slots: T.Group[][]
) {
  for (const slot of slots) {
    const old = slot.slice();
    previous.forEach((entity, index) => {
      if (next.includes(entity)) return;
      const removed = old[index];
      removed?.removeFromParent();
      removed?.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          for (const material of Array.isArray(o.material)
            ? o.material
            : [o.material])
            material.dispose();
        }
        if (o instanceof T.Sprite) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
    });
    slot.length = next.length;
    next.forEach((entity, index) => {
      const oldIndex = previous.indexOf(entity);
      if (oldIndex >= 0 && old[oldIndex]) slot[index] = old[oldIndex]!;
      else delete slot[index];
    });
  }
  previous.splice(0, previous.length, ...next);
}

// Bake stationary coachwork into material batches; the four wheel assemblies stay movable.
function builder(root: T.Group) {
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  const add = (
    geometry: T.BufferGeometry,
    material: T.Material,
    position = new T.Vector3(),
    rotation = new T.Euler(),
  ) => {
    geometry.applyMatrix4(
      new T.Matrix4().compose(
        position,
        new T.Quaternion().setFromEuler(rotation),
        new T.Vector3(1, 1, 1),
      ),
    );
    const list = batches.get(material) ?? [];
    list.push(geometry.index ? geometry.toNonIndexed() : geometry);
    if (geometry.index) geometry.dispose();
    batches.set(material, list);
  };
  const box = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) =>
    add(
      new T.BoxGeometry(w, h, d),
      m,
      new T.Vector3(x, y, z),
      new T.Euler(rx, ry, rz),
    );
  const beam = (
    m: T.Material,
    a: T.Vector3,
    b: T.Vector3,
    width: number,
    depth = width,
  ) => {
    const g = new T.BoxGeometry(width, a.distanceTo(b), depth);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      ),
    );
    add(g, m, a.clone().add(b).multiplyScalar(0.5));
  };
  const finish = (vertexColors = false) => {
    if (vertexColors) {
      const all: T.BufferGeometry[] = [];
      for (const [material, parts] of batches)
        for (const g of parts) {
          const color = (material as T.MeshStandardMaterial).color;
          const colors: number[] = [];
          for (let i = 0; i < g.getAttribute("position").count; i++)
            colors.push(color.r, color.g, color.b);
          g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
          all.push(g);
        }
      batches.clear();
      batches.set(
        cel(
          new T.MeshStandardMaterial({
            vertexColors: true,
            metalness: 0.48,
            roughness: 0.5,
          }),
        ),
        all,
      );
    }
    for (const [material, parts] of batches) {
      const positions: number[] = [],
        normals: number[] = [],
        colors: number[] = [];
      for (const g of parts) {
        positions.push(...g.getAttribute("position").array);
        normals.push(...g.getAttribute("normal").array);
        if (vertexColors) colors.push(...g.getAttribute("color").array);
        g.dispose();
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
      if (vertexColors)
        g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      const mesh = new T.Mesh(g, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  };
  return { add, box, beam, finish };
}

/** Convex loft with independently flat faces. Winding is verified against the hull centre. */
function loft(sections: number[][]) {
  const vertices: T.Vector3[] = [];
  for (const [z, w, low, high, roofWidth = w!] of sections)
    vertices.push(
      new T.Vector3(-w!, low!, z!),
      new T.Vector3(w!, low!, z!),
      new T.Vector3(roofWidth!, high!, z!),
      new T.Vector3(-roofWidth!, high!, z!),
    );
  const centre = vertices
    .reduce((a, v) => a.add(v), new T.Vector3())
    .divideScalar(vertices.length);
  const data: number[] = [];
  const tri = (a: number, b: number, c: number) => {
    const va = vertices[a]!,
      vb = vertices[b]!,
      vc = vertices[c]!;
    const normal = vb.clone().sub(va).cross(vc.clone().sub(va));
    const outside = va.clone().add(vb).add(vc).divideScalar(3).sub(centre);
    for (const v of normal.dot(outside) >= 0 ? [va, vb, vc] : [va, vc, vb])
      data.push(v.x, v.y, v.z);
  };
  for (let j = 0; j < sections.length - 1; j++)
    for (let i = 0; i < 4; i++) {
      const a = j * 4 + i,
        b = j * 4 + ((i + 1) % 4),
        c = b + 4,
        d = a + 4;
      tri(a, b, c);
      tri(a, c, d);
    }
  tri(0, 1, 2);
  tri(0, 2, 3);
  const n = vertices.length;
  tri(n - 4, n - 2, n - 3);
  tri(n - 4, n - 1, n - 2);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(data, 3));
  g.computeVertexNormals();
  return g;
}

export function makeVehicle(variant: Variant = "sport", index = 0) {
  const root = new T.Group();
  root.userData.variant = variant;
  const paint = cel(
    new T.MeshStandardMaterial({
      color: ["#168fd0", "#e86138", "#e9ecdf", "#a63e79"][index % 4],
      metalness: 0.12,
      roughness: 0.55,
    }),
  );
  const trim = cel(
    new T.MeshStandardMaterial({ color: "#151c23", roughness: 0.8 }),
  );
  const metal = cel(
    new T.MeshStandardMaterial({
      color: "#9da9b4",
      metalness: 0.85,
      roughness: 0.28,
    }),
  );
  const glass = cel(
    new T.MeshStandardMaterial({
      color: "#233d4c",
      metalness: 0.48,
      roughness: 0.16,
    }),
  );
  const light = cel(
    new T.MeshStandardMaterial({
      color: "#fff3cf",
      emissive: "#fff1cd",
      emissiveIntensity: 1.1,
    }),
  );
  const tail = cel(
    new T.MeshStandardMaterial({
      color: "#ad181c",
      emissive: "#e01c21",
      emissiveIntensity: 0.7,
    }),
  );
  const b = builder(root),
    truck = variant === "truck",
    van = variant === "van";
  const front = -2.05,
    rear = 2.05,
    belt = truck ? 1.18 : van ? 1.17 : 0.94;
  b.add(
    loft([
      [front, 0.82, 0.47, 0.94, 0.8],
      [-1.94, 0.91, 0.42, Math.max(0.94, belt - 0.07), 0.87],
      [-1.65, 0.96, 0.4, belt, 0.9],
      [1.55, 0.96, 0.4, belt, 0.92],
      [rear, 0.85, 0.46, belt - 0.1, 0.83],
    ]),
    paint,
  );
  // Low splitter, pressed sills, and a fitted front grille.
  b.box(trim, 0, 0.45, -1.99, 1.7, 0.12, 0.25);
  b.box(trim, 0, 0.72, -2.055, 0.79, 0.27, 0.045);
  for (const x of [-0.98, 0.98]) b.box(trim, x, 0.48, 0, 0.1, 0.12, 2.85);
  for (let x = -0.33; x <= 0.34; x += 0.11)
    b.box(metal, x, 0.72, -2.083, 0.018, 0.19, 0.018);
  const y0 = belt + 0.02,
    yt = van ? 2.16 : truck ? 1.95 : 1.44;
  const z0 = van ? -1.48 : truck ? -1.04 : -0.99,
    z1 = van ? 1.86 : truck ? 0.35 : 1.22;
  const top0 = van ? -1.15 : truck ? -0.73 : -0.39,
    top1 = van ? 1.68 : truck ? 0.25 : 0.68;
  if (van) {
    b.add(
      loft([
        [z0, 0.86, y0, yt - 0.08, 0.72],
        [z0 + 0.16, 0.91, y0, yt, 0.77],
        [z1 - 0.16, 0.91, y0, yt, 0.77],
        [z1, 0.86, y0, yt - 0.06, 0.73],
      ]),
      paint,
    );
    // Separate dark windscreen follows the cab rake, with a painted centre seam behind.
    b.box(glass, 0, 1.7, z0 - 0.012, 1.53, 0.67, 0.025);
    b.box(paint, 0, 1.7, z0 - 0.03, 0.045, 0.7, 0.025);
    for (const x of [-1, 1]) {
      b.box(glass, x * 0.88, 1.64, -0.91, 0.035, 0.65, 0.68, 0, 0, x * 0.17);
      b.box(trim, x * 0.925, 1.22, 0.63, 0.018, 0.026, 1.95);
      b.box(metal, x * 0.929, 1.48, -0.01, 0.025, 0.05, 0.24);
      b.box(trim, x * 0.93, 1.52, 0.15, 0.018, 0.57, 0.018);
    }
    b.box(trim, 0, 1.56, 1.984, 0.022, 1.04, 0.023);
  } else {
    b.add(
      loft([
        [z0, 0.82, y0, y0 + 0.025, 0.82],
        [top0, 0.72, y0, yt, 0.68],
        [top1, 0.72, y0, yt, 0.68],
        [z1, 0.84, y0, y0 + 0.025, 0.84],
      ]),
      glass,
    );
    b.box(
      paint,
      0,
      yt + 0.015,
      (top0 + top1) / 2,
      1.41,
      0.075,
      top1 - top0 + 0.06,
    );
    for (const side of [-1, 1]) {
      const p = (x: number, y: number, z: number) =>
        new T.Vector3(side * x, y, z);
      b.beam(paint, p(0.84, y0, z0), p(0.69, yt, top0), 0.065);
      b.beam(paint, p(0.84, y0, z1), p(0.69, yt, top1), truck ? 0.09 : 0.12);
      b.beam(trim, p(0.82, y0, 0.21), p(0.69, yt, 0.17), 0.055);
      b.box(metal, side * 0.94, belt - 0.05, 0.45, 0.027, 0.045, 0.23);
      b.box(trim, side * 0.963, 0.8, 0.23, 0.012, 0.31, 0.016);
    }
  }
  if (truck) {
    b.box(trim, 0, 1.17, 1.18, 1.48, 0.06, 1.44);
    for (const x of [-0.86, 0.86]) {
      b.box(paint, x, 1.35, 1.24, 0.22, 0.39, 1.55);
      b.box(trim, x, 1.565, 1.24, 0.23, 0.045, 1.56);
    }
    b.box(paint, 0, 1.35, 1.95, 1.6, 0.39, 0.16);
    b.box(metal, 0, 1.48, 2.041, 0.27, 0.065, 0.025);
    for (let x = -0.6; x <= 0.6; x += 0.2)
      b.box(metal, x, 1.207, 1.2, 0.023, 0.012, 1.22);
  }
  // Fitted light clusters follow the front and rear fascia, never float outside the shell.
  for (const side of [-1, 1]) {
    const x = side * 0.6;
    b.box(trim, x, 0.83, -2.04, 0.42, 0.18, 0.045);
    b.box(light, x, 0.86, -2.064, 0.36, 0.055, 0.015);
    b.box(metal, x, 0.79, -2.064, 0.35, 0.015, 0.016);
    b.box(
      tail,
      side * 0.72,
      van ? 1.04 : 0.84,
      2.036,
      van ? 0.14 : 0.39,
      van ? 0.45 : 0.13,
      0.035,
    );
    b.box(trim, side * 1.02, belt + 0.17, z0 + 0.27, 0.27, 0.13, 0.27);
    b.box(glass, side * 1.12, belt + 0.18, z0 + 0.29, 0.02, 0.1, 0.19);
  }
  b.box(metal, 0, 0.65, 2.059, 0.42, 0.13, 0.023);
  // A compact roof launcher keeps the trap vehicle readable without dominating its silhouette.
  const launcher = new T.CylinderGeometry(0.095, 0.13, 0.52, 10);
  launcher.rotateX(-0.92);
  b.add(launcher, metal, new T.Vector3(0, yt + 0.15, truck ? -0.12 : 0.38));
  b.box(trim, 0, yt + 0.06, truck ? -0.12 : 0.38, 0.36, 0.11, 0.38);
  b.finish();
  root.children[0]!.name = "carBody";
  for (const side of [-1, 1])
    for (const z of [-1.31, 1.32]) {
      const wheel = new T.Group();
      wheel.name = "wheel";
      wheel.userData.radius = 0.43;
      wheel.position.set(side * 0.96, 0.43, z);
      const wb = builder(wheel);
      const tyre = new T.CylinderGeometry(0.43, 0.43, 0.26, 20);
      tyre.rotateZ(Math.PI / 2);
      wb.add(tyre, trim);
      const rim = new T.CylinderGeometry(0.305, 0.305, 0.025, 20);
      rim.rotateZ(Math.PI / 2);
      wb.add(rim, metal, new T.Vector3(side * 0.143, 0, 0));
      const recess = new T.CylinderGeometry(0.255, 0.255, 0.027, 20);
      recess.rotateZ(Math.PI / 2);
      wb.add(recess, trim, new T.Vector3(side * 0.16, 0, 0));
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5;
        wb.box(
          metal,
          side * 0.181,
          Math.cos(angle) * 0.14,
          Math.sin(angle) * 0.14,
          0.029,
          0.26,
          0.049,
          angle,
          0,
          0,
        );
      }
      const hub = new T.CylinderGeometry(0.075, 0.075, 0.045, 12);
      hub.rotateZ(Math.PI / 2);
      wb.add(hub, metal, new T.Vector3(side * 0.19, 0, 0));
      wb.finish(true);
      root.add(wheel);
    }
  root.userData.paint = paint;
  return root;
}

export function makeAircraft() {
  const root = new T.Group();
  const hull = cel(
    new T.MeshStandardMaterial({
      color: "#dbe2e7",
      metalness: 0.55,
      roughness: 0.31,
    }),
  );
  const blue = cel(
    new T.MeshStandardMaterial({
      color: "#24557c",
      metalness: 0.5,
      roughness: 0.3,
    }),
  );
  const dark = cel(
    new T.MeshStandardMaterial({
      color: "#152633",
      metalness: 0.4,
      roughness: 0.33,
    }),
  );
  const b = builder(root);
  // Executive jet: narrow fuselage, swept lifting surfaces and twin rear turbofans.
  const sections = [
    [-4.72, 0.095],
    [-4.63, 0.18],
    [-4.25, 0.34],
    [-3.4, 0.53],
    [-2.6, 0.58],
    [2.5, 0.58],
    [3.8, 0.32],
    [4.6, 0.045],
  ];
  const vertices: number[] = [],
    indices: number[] = [];
  for (const [z, r] of sections)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      vertices.push(Math.cos(a) * r!, Math.sin(a) * r! * 0.96, z!);
    }
  for (let j = 0; j < sections.length - 1; j++)
    for (let i = 0; i < 16; i++) {
      const a = j * 16 + i,
        c = j * 16 + ((i + 1) % 16);
      indices.push(a, c, a + 16, c, c + 16, a + 16);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, hull);
  const nose = new T.CircleGeometry(0.095, 16);
  nose.rotateY(Math.PI);
  b.add(nose, hull, new T.Vector3(0, 0, -4.72));
  const foil = (points: number[], y: number, material: T.Material) => {
    const s = new T.Shape();
    s.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2)
      s.lineTo(points[i]!, points[i + 1]!);
    s.closePath();
    const geo = new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    b.add(geo, material, new T.Vector3(0, y, 0));
  };
  // Shape y maps to world z after rotation. Leading edge sweeps aft toward each tip.
  for (const side of [-1, 1]) {
    foil(
      [
        side * 0.4,
        -1.05,
        side * 5.6,
        1.28,
        side * 5.7,
        1.83,
        side * 4.9,
        1.96,
        side * 0.4,
        1.05,
      ],
      -0.11,
      hull,
    );
    foil(
      [side * 0.23, 2.9, side * 2.15, 3.85, side * 2.2, 4.28, side * 0.2, 3.83],
      0.32,
      blue,
    );
    // Long aileron line and blue tips make wing direction readable from above.
    b.box(blue, side * 5.22, -0.105, 1.66, 0.55, 0.025, 0.3, 0, side * 0.28, 0);
    for (let z = -2.2; z < 2.15; z += 0.46)
      b.box(dark, side * 0.563, 0.19, z, 0.025, 0.15, 0.23, 0, 0, side * -0.28);
    const nacelle = new T.CylinderGeometry(0.36, 0.3, 1.65, 20);
    nacelle.rotateX(Math.PI / 2);
    b.add(nacelle, hull, new T.Vector3(side * 0.92, -0.03, 2.12));
    const intake = new T.CylinderGeometry(0.29, 0.29, 0.035, 20);
    intake.rotateX(Math.PI / 2);
    b.add(intake, dark, new T.Vector3(side * 0.92, -0.03, 1.28));
    const exhaust = new T.CylinderGeometry(0.21, 0.21, 0.09, 16);
    exhaust.rotateX(Math.PI / 2);
    b.add(exhaust, dark, new T.Vector3(side * 0.92, -0.03, 2.96));
    b.box(blue, side * 0.65, 0.04, 2.26, 0.44, 0.12, 0.67);
  }
  // Swept vertical stabilizer, an extruded side profile rather than a cone.
  const finShape = new T.Shape();
  finShape.moveTo(2.65, 0.3);
  finShape.lineTo(3.71, 2.1);
  finShape.lineTo(4.18, 2.12);
  finShape.lineTo(4.35, 0.24);
  finShape.closePath();
  const fin = new T.ExtrudeGeometry(finShape, {
    depth: 0.1,
    bevelEnabled: false,
  });
  fin.rotateY(-Math.PI / 2);
  b.add(fin, blue, new T.Vector3(0.05, 0, 0));
  b.box(dark, 0, 0.375, -3.48, 0.7, 0.23, 0.65, -0.3);
  b.box(hull, 0, 0.49, -3.52, 0.045, 0.035, 0.67, -0.3);
  b.finish();
  return root;
}

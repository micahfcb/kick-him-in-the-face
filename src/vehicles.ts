import * as T from "three";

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

// Smooth coachwork and separate rubber, glass and metal read well at phone scale.
export function makeVehicle(variant: Variant = "sport", index = 0) {
  const root = new T.Group();
  root.userData.variant = variant;
  const paint = new T.MeshStandardMaterial({
    color: ["#327cce", "#dd6b35", "#e6e7e5", "#9a467b"][index % 4],
    metalness: 0.48,
    roughness: 0.27,
  });
  const glass = new T.MeshStandardMaterial({
    color: "#143e51",
    metalness: 0.55,
    roughness: 0.14,
  });
  const rubber = new T.MeshStandardMaterial({
    color: "#172028",
    roughness: 0.9,
  });
  const chrome = new T.MeshStandardMaterial({
    color: "#c5d2dc",
    metalness: 0.85,
    roughness: 0.24,
  });
  const lamp = new T.MeshBasicMaterial({ color: "#fff4c7" });
  const tail = new T.MeshBasicMaterial({ color: "#ff3d38" });
  const shape = (
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 16, 10), material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w / 2, h / 2, d / 2);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  const shell = shape(paint, 0, 0.77, 0, 1.95, 0.85, 3.75);
  shell.name = "carBody";
  const truck = variant === "truck",
    van = variant === "van";
  shape(
    glass,
    0,
    van ? 1.32 : 1.17,
    truck ? -0.45 : 0.12,
    1.62,
    van ? 1.4 : 0.95,
    van ? 2.95 : truck ? 1.45 : 2.05,
  );
  shape(
    paint,
    0,
    van ? 1.82 : 1.55,
    truck ? -0.4 : 0.25,
    1.61,
    0.23,
    van ? 2.6 : 1.4,
  );
  if (truck) {
    shape(rubber, 0, 1.01, 1.05, 1.45, 0.18, 1.1);
    for (const x of [-0.82, 0.82]) shape(paint, x, 1.1, 1.03, 0.28, 0.5, 1.35);
    shape(paint, 0, 1.1, 1.58, 1.6, 0.5, 0.22);
  }
  for (const x of [-0.91, 0.91]) {
    for (const z of [-1.13, 1.13]) {
      const wheel = new T.Mesh(
        new T.CylinderGeometry(0.44, 0.44, 0.24, 18),
        rubber,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.44, z);
      wheel.name = "wheel";
      root.add(wheel);
      const hub = new T.Mesh(
        new T.CylinderGeometry(0.24, 0.24, 0.255, 10),
        chrome,
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      root.add(hub);
    }
    shape(glass, x, 1.22, -0.47, 0.25, 0.16, 0.31);
  }
  for (const x of [-0.64, 0.64]) {
    shape(lamp, x, 0.86, -1.65, 0.49, 0.17, 0.18);
    shape(tail, x, 0.81, 1.69, 0.42, 0.17, 0.15);
  }
  shape(rubber, 0, 0.56, -1.7, 0.87, 0.23, 0.16);
  shape(chrome, 0, 0.43, -1.53, 1.55, 0.1, 0.17);
  const launcher = new T.Mesh(
    new T.CylinderGeometry(0.13, 0.17, 0.72, 12),
    chrome,
  );
  launcher.rotation.x = -0.9;
  launcher.position.set(0, van ? 1.9 : 1.68, 0.45);
  root.add(launcher);
  root.userData.paint = paint;
  return root;
}

export function makeAircraft() {
  const root = new T.Group();
  const hull = new T.MeshStandardMaterial({
    color: "#edf2f5",
    metalness: 0.5,
    roughness: 0.3,
  });
  const blue = new T.MeshStandardMaterial({
    color: "#205890",
    metalness: 0.45,
    roughness: 0.3,
  });
  const dark = new T.MeshStandardMaterial({
    color: "#15394c",
    metalness: 0.4,
    roughness: 0.2,
  });
  const body = new T.Mesh(new T.SphereGeometry(1, 20, 12), hull);
  body.scale.set(0.68, 0.65, 4.8);
  root.add(body);
  const cockpit = new T.Mesh(new T.SphereGeometry(1, 12, 8), dark);
  cockpit.position.set(0, 0.38, -3.1);
  cockpit.scale.set(0.56, 0.4, 1.0);
  root.add(cockpit);
  const wing = (
    points: number[],
    y: number,
    z: number,
    material: T.Material,
  ) => {
    const outline = new T.Shape();
    outline.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2)
      outline.lineTo(points[i]!, points[i + 1]!);
    outline.closePath();
    const mesh = new T.Mesh(
      new T.ExtrudeGeometry(outline, {
        depth: 0.12,
        bevelEnabled: true,
        bevelSize: 0.06,
        bevelThickness: 0.04,
        bevelSegments: 1,
        steps: 1,
      }),
      material,
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y, z);
    root.add(mesh);
    return mesh;
  };
  wing(
    [
      -6, -1, -0.5, 1.6, 0.5, 1.6, 6, -1, 6, -1.7, 0.5, -0.2, -0.5, -0.2, -6,
      -1.7,
    ],
    0,
    0,
    hull,
  );
  wing(
    [
      -2.6, -0.8, -0.3, 0.8, 0.3, 0.8, 2.6, -0.8, 2.5, -1.2, 0, -0.3, -2.5,
      -1.2,
    ],
    0.2,
    3.4,
    blue,
  );
  const fin = new T.Mesh(new T.ConeGeometry(0.95, 2.2, 3), blue);
  fin.scale.z = 0.14;
  fin.position.set(0, 1.05, 3.3);
  fin.rotation.y = Math.PI / 2;
  root.add(fin);
  for (const x of [-2, 2]) {
    const engine = new T.Mesh(new T.CylinderGeometry(0.34, 0.4, 1.8, 14), hull);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(x, -0.44, 0.35);
    root.add(engine);
    const intake = new T.Mesh(new T.CircleGeometry(0.29, 14), dark);
    intake.rotation.y = Math.PI;
    intake.position.set(x, -0.44, -0.57);
    root.add(intake);
  }
  const scanner = new T.Mesh(
    new T.SphereGeometry(0.3, 12, 8),
    new T.MeshBasicMaterial({ color: "#80f7ff" }),
  );
  scanner.position.set(0, -0.68, -1.1);
  root.add(scanner);
  root.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true;
  });
  return root;
}

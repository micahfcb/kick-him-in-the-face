import * as T from "three";
import { framing, renderPixelRatio } from "./framing.ts";
import { createEnvironment } from "./environment.ts";
import {
  aim,
  kickRange,
  freeBall,
  inGoal,
  GOAL_RADIUS,
  type Game,
} from "./game.ts";
import { teams } from "./cities.ts";
import { conformRing } from "./field-surface.ts";
import { ground, weather, type Weather } from "./field.ts";

type Cube = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  c: T.ColorRepresentation;
};
type Mini = {
  root: T.Group;
  body: T.Group;
  arms: T.Group[];
  legs: T.Group[];
  shield: T.Mesh;
  ring: T.Mesh;
  knees: T.Group[];
  elbows: T.Group[];
  kickTime: number;
};
const ink = "#09244c",
  white = "#ffffff",
  gold = "#ffdb34";
const cubeGeo = new T.BoxGeometry(1, 1, 1);
const flat = new T.MeshLambertMaterial({ color: white });
const circleGeo = new T.CircleGeometry(1, 32);
const materialCache = new Map<string, T.MeshLambertMaterial>();
function mat(c: string) {
  if (!materialCache.has(c))
    materialCache.set(c, new T.MeshLambertMaterial({ color: c }));
  return materialCache.get(c)!;
}
function box(
  g: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = new T.Mesh(cubeGeo, mat(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
function batch(g: T.Object3D, items: Cube[]) {
  if (!items.length) return;
  const m = new T.InstancedMesh(cubeGeo, flat, items.length),
    a = new T.Object3D(),
    c = new T.Color();
  items.forEach((b, i) => {
    a.position.set(b.x, b.y, b.z);
    a.scale.set(b.w, b.h, b.d);
    a.updateMatrix();
    m.setMatrixAt(i, a.matrix);
    m.setColorAt(i, c.set(b.c));
  });
  m.castShadow = true;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  g.add(m);
  return m;
}
function batchJoint(group: T.Group) {
  const cubes: Cube[] = [];
  for (const child of [...group.children])
    if (
      child instanceof T.Mesh &&
      child.geometry === cubeGeo &&
      child.rotation.z === 0
    ) {
      cubes.push({
        x: child.position.x,
        y: child.position.y,
        z: child.position.z,
        w: child.scale.x,
        h: child.scale.y,
        d: child.scale.z,
        c: (child.material as T.MeshLambertMaterial).color.getHex(),
      });
      group.remove(child);
    }
  batch(group, cubes);
}
function label(text: string, color = white, bg = "transparent", size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = size;
  const c = canvas.getContext("2d")!;
  if (bg !== "transparent") {
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(4, 8, 248, size - 16, 22);
    c.fill();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `900 ${size * 0.64}px Arial,sans-serif`;
  c.strokeStyle = ink;
  c.lineWidth = size * 0.075;
  c.lineJoin = "round";
  c.strokeText(text, 128, size * 0.53);
  c.fillStyle = color;
  c.fillText(text, 128, size * 0.53);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const m = new T.SpriteMaterial({ map: texture, depthTest: false });
  const s = new T.Sprite(m);
  s.renderOrder = 8;
  s.scale.set(2.2, (2.2 * size) / 256, 1);
  return s;
}
function disc(
  g: T.Object3D,
  x: number,
  z: number,
  r: number,
  color: string,
  opacity = 1,
  y = 0.035,
) {
  const m = new T.Mesh(
    circleGeo,
    new T.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.scale.setScalar(r);
  g.add(m);
  return m;
}
function ring(g: T.Object3D, r: number, color: string, width = 0.08) {
  const m = new T.Mesh(
    new T.RingGeometry(r - width, r, 40),
    new T.MeshBasicMaterial({ color, side: T.DoubleSide, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  m.position.y = 0.065;
  g.add(m);
  return m;
}
function mini(id: number, color: string, accent: string): Mini {
  const root = new T.Group(),
    body = new T.Group();
  root.add(body);
  body.rotation.order = "YXZ";
  const skin = [
    "#bb713c",
    "#f1b57a",
    "#8b4d2c",
    "#e6a472",
    "#cc8856",
    "#f0c192",
    "#875538",
    "#eab17d",
  ][id % 8]!;
  const hair = [
    "#34251f",
    "#533020",
    "#211d23",
    "#e6c452",
    "#302021",
    "#bb7135",
    "#332820",
    "#201e23",
  ][id % 8]!;
  const cubes: Cube[] = [];
  const add = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => cubes.push({ c, x, y, z, w, h, d });
  add(color, 0, 1.25, 0, 0.89, 0.79, 0.54);
  add(white, 0, 1.61, -0.02, 0.32, 0.12, 0.58);
  add(color, 0, 1.56, -0.04, 0.16, 0.17, 0.61);
  add("#17365b", 0, 0.78, 0, 0.83, 0.3, 0.55);
  add(accent, -0.35, 1.25, 0, 0.055, 0.6, 0.57);
  add(accent, 0.35, 1.25, 0, 0.055, 0.6, 0.57);
  add(skin, 0, 1.98, -0.035, 0.82, 0.72, 0.73);
  add(skin, -0.45, 1.96, 0, 0.16, 0.25, 0.27);
  add(skin, 0.45, 1.96, 0, 0.16, 0.25, 0.27);
  // Square expressive face looks toward local -Z.
  add(ink, -0.19, 2.01, -0.415, 0.12, 0.18, 0.035);
  add(ink, 0.19, 2.01, -0.415, 0.12, 0.18, 0.035);
  add(white, -0.21, 2.055, -0.438, 0.035, 0.06, 0.02);
  add(white, 0.17, 2.055, -0.438, 0.035, 0.06, 0.02);
  add("#f3c39a", 0, 1.9, -0.44, 0.13, 0.11, 0.09);
  add("#612d23", 0, 1.8, -0.412, 0.32, 0.085, 0.035);
  add(white, 0, 1.825, -0.436, 0.24, 0.035, 0.015);
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 1; z++) {
      const h = 0.22 + ((x * x + z * 3 + id + 20) % 3) * 0.055;
      add(hair, x * 0.185, 2.35 + h * 0.2, z * 0.185 + 0.045, 0.22, h, 0.23);
      if ((x === -2 || x === 2) && z >= 0)
        add(hair, x * 0.185, 2.17, z * 0.185 + 0.04, 0.23, 0.3, 0.24);
    }
  // Rear skull is fully covered: the camera sees curls, never a blank skin face.
  for (let x = -2; x <= 2; x++)
    for (let y = 0; y < 3; y++)
      add(
        hair,
        x * 0.18,
        1.89 + y * 0.18,
        0.345 + (x % 2) * 0.025,
        0.23,
        0.24,
        0.22,
      );
  batch(body, cubes);
  const elbows: T.Group[] = [],
    knees: T.Group[] = [];
  const arms = [-1, 1].map((side) => {
    const p = new T.Group();
    p.position.set(side * 0.58, 1.5, 0);
    box(p, color, 0, -0.15, 0, 0.34, 0.38, 0.38);
    box(p, accent, 0, -0.32, 0, 0.35, 0.08, 0.39);
    const elbow = new T.Group();
    elbow.position.y = -0.34;
    box(elbow, skin, 0, -0.18, 0, 0.29, 0.35, 0.31);
    box(elbow, skin, 0, -0.38, -0.03, 0.34, 0.23, 0.35);
    batchJoint(elbow);
    batchJoint(p);
    p.add(elbow);
    elbows.push(elbow);
    body.add(p);
    return p;
  });
  const legs = [-1, 1].map((side) => {
    const p = new T.Group();
    p.position.set(side * 0.24, 0.75, 0);
    box(p, skin, 0, -0.14, 0, 0.3, 0.29, 0.33);
    const knee = new T.Group();
    knee.position.y = -0.28;
    box(knee, white, 0, -0.15, 0, 0.32, 0.3, 0.36);
    // Longer toe points local -Z, matching eyes and movement.
    box(knee, ink, 0, -0.35, -0.14, 0.39, 0.2, 0.69);
    box(knee, gold, 0, -0.44, -0.18, 0.4, 0.055, 0.65);
    box(knee, white, 0, -0.27, -0.32, 0.23, 0.045, 0.12);
    batchJoint(knee);
    batchJoint(p);
    p.add(knee);
    knees.push(knee);
    body.add(p);
    return p;
  });
  // A fixed jersey number on +Z, with no billboard or face on the back.
  if (id === 0) {
    box(body, ink, 0, 1.25, 0.282, 0.5, 0.57, 0.025);
    box(body, white, 0, 1.46, 0.305, 0.38, 0.095, 0.025);
    const stroke = box(body, white, 0.045, 1.23, 0.305, 0.1, 0.45, 0.025);
    stroke.rotation.z = -0.32;
  }
  root.userData.kit = color + accent;
  const shadow = disc(root, 0.13, 0.1, 0.8, ink, 0.35, 0.018);
  shadow.scale.z = 0.8;
  const r = ring(
    root,
    id === 0 ? 0.98 : 0.7,
    id === 0 ? gold : color,
    id === 0 ? 0.14 : 0.07,
  );
  const shield = new T.Mesh(
    new T.SphereGeometry(1.1, 14, 10),
    new T.MeshBasicMaterial({
      color: "#78e9ff",
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    }),
  );
  shield.position.y = 1.12;
  root.add(shield);
  shield.visible = false;
  return {
    root,
    body,
    arms,
    legs,
    knees,
    elbows,
    shield,
    ring: r,
    kickTime: 1,
  };
}
function car(): T.Group {
  const g = new T.Group(),
    a: Cube[] = [];
  const b = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => a.push({ c, x, y, z, w, h, d });
  b("#987373", 0, 0.42, 0, 1.55, 0.28, 2.7);
  b("#fff5ee", 0, 0.78, 0, 1.65, 0.55, 2.65);
  b("#fff5ee", 0, 1.13, 0.12, 1.48, 0.22, 2.2);
  b("#fff5ee", 0, 1.36, 0.24, 1.23, 0.48, 1.25);
  b("#b9e8ff", 0, 1.4, -0.43, 1.08, 0.35, 0.055);
  b("#19394f", 0, 1.4, 0.89, 1.08, 0.3, 0.04);
  b("#8fd7ff", -0.64, 1.4, 0.22, 0.04, 0.31, 1.1);
  b("#8fd7ff", 0.64, 1.4, 0.22, 0.04, 0.31, 1.1);
  b("#fff5ee", 0, 1.66, 0.24, 1.32, 0.15, 1.38);
  for (const x of [-0.27, 0.27]) {
    b(white, x, 1.11, -0.86, 0.17, 0.03, 0.95);
    b(white, x, 1.75, 0.23, 0.17, 0.025, 1.3);
    b(white, x, 1.1, 1.13, 0.17, 0.03, 0.32);
  }
  b(ink, 0, 0.63, -1.38, 0.82, 0.25, 0.08);
  b("#daf9ff", -0.6, 0.86, -1.37, 0.38, 0.2, 0.07);
  b("#daf9ff", 0.6, 0.86, -1.37, 0.38, 0.2, 0.07);
  b("#ff553d", -0.6, 0.8, 1.37, 0.35, 0.18, 0.07);
  b("#ff553d", 0.6, 0.8, 1.37, 0.35, 0.18, 0.07);
  b("#b6d2e5", 0, 0.41, -1.4, 1.5, 0.12, 0.15);
  for (const x of [-0.83, 0.83])
    for (const z of [-0.86, 0.9]) {
      b("#172238", x, 0.4, z, 0.27, 0.65, 0.65);
      b("#b3c7d3", x * 1.18, 0.4, z, 0.03, 0.33, 0.33);
    }
  const body = batch(g, a)!;
  body.material = flat.clone();
  body.name = "carBody";
  disc(g, 0.15, 0.1, 1.4, ink, 0.24);
  return g;
}
function football() {
  const g = new T.Group();
  const geo = new T.IcosahedronGeometry(0.43, 2);
  const shell = new T.Mesh(geo, new T.MeshLambertMaterial({ color: white }));
  shell.name = "shell";
  shell.castShadow = true;
  g.add(shell);
  const source = new T.IcosahedronGeometry(1, 0);
  const vs = source.getAttribute("position");
  const points = new Map<string, T.Vector3>();
  for (let i = 0; i < vs.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(vs, i).normalize();
    points.set(
      v
        .toArray()
        .map((n) => n.toFixed(2))
        .join(),
      v,
    );
  }
  const patches = [...points.values()];
  for (const colored of [false, true]) {
    const directions = patches.filter((_, i) => !colored || i % 2 === 0);
    const panels = new T.InstancedMesh(
      new T.CircleGeometry(colored ? 0.145 : 0.155, 5),
      new T.MeshLambertMaterial({ color: colored ? white : "#14243c" }),
      directions.length,
    );
    const transform = new T.Object3D();
    directions.forEach((v, i) => {
      transform.position.copy(v).multiplyScalar(colored ? 0.432 : 0.427);
      transform.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), v);
      transform.updateMatrix();
      panels.setMatrixAt(i, transform.matrix);
    });
    panels.computeBoundingSphere();
    if (colored) panels.name = "orange";
    g.add(panels);
  }
  source.dispose();
  const rim = new T.Mesh(
    new T.SphereGeometry(0.48, 14, 10),
    new T.MeshBasicMaterial({
      color: "#ffb35c",
      transparent: true,
      opacity: 0.45,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  rim.name = "rim";
  g.add(rim);
  return g;
}

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor("#91d8ff");
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let lastShadow = -Infinity;
  const scene = new T.Scene();
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 16;
  skyCanvas.height = 512;
  const skyContext = skyCanvas.getContext("2d")!;
  const skyGradient = skyContext.createLinearGradient(0, 0, 0, 512);
  skyGradient.addColorStop(0, "#087ff2");
  skyGradient.addColorStop(0.6, "#62c8ff");
  skyGradient.addColorStop(1, "#d3f4ff");
  skyContext.fillStyle = skyGradient;
  skyContext.fillRect(0, 0, 16, 512);
  const skyTexture = new T.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = T.SRGBColorSpace;
  scene.background = skyTexture;
  scene.fog = new T.Fog("#a1d9ef", 135, 370);
  scene.add(new T.HemisphereLight("#e1f2ff", "#b4c8ac", 2.0));
  const sun = new T.DirectionalLight("#fff0cf", 2.4);
  sun.position.set(-22, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.far = 160;
  sun.shadow.normalBias = 0.06;
  sun.shadow.bias = -0.00035;
  scene.add(sun, sun.target);
  let venueWeather: Weather = "clear";
  const camera = new T.PerspectiveCamera(55, 1, 0.1, 360);
  const follow = new T.Vector3();
  let cameraYaw = 0;
  let cameraReady = false;
  let watched = -1;
  const edgeCues = Array.from({ length: 4 }, (_, i) => {
    const sprite = label(
      i === 0 ? "BALL" : "! CAR",
      i === 0 ? gold : white,
      i === 0 ? ink : i < 4 ? "#c52c20" : ink,
      96,
    );
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });
  const world = new T.Group();
  scene.add(world);
  let city = -1;
  let lastGame: Game | null = null;
  const players: Mini[] = [],
    balls: T.Group[] = [],
    ballDanger: T.Group[] = [],
    cars: T.Group[] = [],
    carWarnings: T.Group[] = [],
    pickups: T.Group[] = [];
  const ballVisuals: {
    holder: number | null;
    release: number;
    from: T.Vector3;
  }[] = [];
  const boundary = new T.Group();
  scene.add(boundary);
  const boundaryCore = new T.Mesh(
    new T.RingGeometry(0.988, 1, 128),
    new T.MeshBasicMaterial({ color: "#8dfaff", side: T.DoubleSide }),
  );
  boundaryCore.rotation.x = -Math.PI / 2;
  boundaryCore.position.y = 0.055;
  boundary.add(boundaryCore);
  const boundaryGlow = new T.Mesh(
    new T.RingGeometry(0.97, 1.025, 128),
    new T.MeshBasicMaterial({
      color: "#21c7ff",
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  boundaryGlow.rotation.x = -Math.PI / 2;
  boundaryGlow.position.y = 0.045;
  boundary.add(boundaryGlow);
  const boundaryWall = new T.Mesh(
    new T.CylinderGeometry(1, 1, 2.7, 128, 1, true),
    new T.MeshBasicMaterial({
      color: "#60eaff",
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    }),
  );
  boundaryWall.position.y = 1.35;
  boundary.add(boundaryWall);
  const boundarySparks = new T.InstancedMesh(
    cubeGeo,
    new T.MeshBasicMaterial({ color: "#c5ffff" }),
    64,
  );
  boundarySparks.frustumCulled = false;
  scene.add(boundarySparks);
  const sparkTransform = new T.Object3D();
  const goalVisual = new T.Group();
  scene.add(goalVisual);
  const goalFrame = new T.Group();
  goalVisual.add(goalFrame);
  for (const x of [-4.4, 4.4]) {
    box(goalFrame, white, x, 1.9, 2.5, 0.22, 3.8, 0.22);
    box(goalFrame, "#71efff", x, 0.12, 3.6, 0.18, 0.24, 2.3);
  }
  box(goalFrame, white, 0, 3.8, 2.5, 9, 0.24, 0.24);
  box(goalFrame, "#71efff", 0, 0.18, 4.7, 9, 0.15, 0.18);
  const netPoints: number[] = [];
  for (let x = -4.4; x <= 4.41; x += 0.55)
    netPoints.push(x, 0, 4.7, x, 3.8, 2.5);
  for (let y = 0.4; y <= 3.81; y += 0.4)
    netPoints.push(
      -4.4,
      y,
      4.7 - (y / 3.8) * 2.2,
      4.4,
      y,
      4.7 - (y / 3.8) * 2.2,
    );
  const netGeo = new T.BufferGeometry();
  netGeo.setAttribute("position", new T.Float32BufferAttribute(netPoints, 3));
  const net = new T.LineSegments(
    netGeo,
    new T.LineBasicMaterial({
      color: "#d8ffff",
      transparent: true,
      opacity: 0.48,
    }),
  );
  goalFrame.add(net);
  const safeFootprint = new T.Group();
  scene.add(safeFootprint);
  const safeRing = ring(safeFootprint, GOAL_RADIUS, "#adffff", 0.26);
  const safeGlow = ring(safeFootprint, GOAL_RADIUS + 0.18, "#2cd9ed", 0.45);
  (safeGlow.material as T.MeshBasicMaterial).transparent = true;
  (safeGlow.material as T.MeshBasicMaterial).opacity = 0.22;
  const safeFill = new T.Mesh(
    new T.CircleGeometry(GOAL_RADIUS, 80),
    new T.MeshBasicMaterial({
      color: "#42e6f1",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  safeFill.rotation.x = -Math.PI / 2;
  safeFill.position.y = 0.04;
  safeFootprint.add(safeFill);
  const goalBeacon = label("SAFE", white, "#107b91", 96);
  goalBeacon.position.set(0, 5, 2.5);
  goalVisual.add(goalBeacon);
  const goalCountdown = Array.from({ length: 11 }, (_, i) => {
    const s = label(String(i + 1), white, "#107b91", 128);
    s.position.set(0, 5, 2.5);
    s.scale.set(1.6, 1, 1);
    s.visible = false;
    goalVisual.add(s);
    return s;
  });
  // Small weather particles stay around the camera; the whole field is never simulated.
  const rainPositions = new Float32Array(160 * 6),
    snowPositions = new Float32Array(160 * 3);
  const rainGeo = new T.BufferGeometry(),
    snowGeo = new T.BufferGeometry();
  rainGeo.setAttribute("position", new T.BufferAttribute(rainPositions, 3));
  snowGeo.setAttribute("position", new T.BufferAttribute(snowPositions, 3));
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({
      color: "#e1f4ff",
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    }),
  );
  const snow = new T.Points(
    snowGeo,
    new T.PointsMaterial({
      color: white,
      size: 0.13,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = false;
  snow.frustumCulled = false;
  scene.add(rain, snow);
  const cues = new T.Group();
  scene.add(cues);
  const aimGroup = new T.Group();
  cues.add(aimGroup);
  // All guide geometry lies on the turf and is depth tested by players and balls.
  const path = (parent: T.Group, color: string) => {
    const segments: T.Mesh[] = [];
    for (let i = 0; i < 24; i++) {
      const dash = new T.Group();
      const border = new T.Mesh(
        new T.PlaneGeometry(0.68, 0.81),
        new T.MeshBasicMaterial({ color: ink }),
      );
      border.rotation.x = -Math.PI / 2;
      border.position.y = 0.065;
      const fill = new T.Mesh(
        new T.PlaneGeometry(0.46, 0.66),
        new T.MeshBasicMaterial({ color }),
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.071;
      dash.add(border, fill);
      parent.add(dash);
      segments.push(border);
    }
    return segments;
  };
  const aimDashes = path(aimGroup, white);
  const tipShape = new T.Shape();
  tipShape.moveTo(0, -0.72);
  tipShape.lineTo(0.58, 0.3);
  tipShape.lineTo(0.19, 0.15);
  tipShape.lineTo(0.19, 0.6);
  tipShape.lineTo(-0.19, 0.6);
  tipShape.lineTo(-0.19, 0.15);
  tipShape.lineTo(-0.58, 0.3);
  tipShape.closePath();
  const aimTip = new T.Group();
  for (const [color, scale, y] of [
    [ink, 1.2, 0.075],
    [gold, 1, 0.082],
  ] as const) {
    const mesh = new T.Mesh(
      new T.ShapeGeometry(tipShape),
      new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.scale.setScalar(scale * 1.42);
    mesh.position.y = y;
    aimTip.add(mesh);
  }
  aimGroup.add(aimTip);
  const retrieve = new T.Group();
  cues.add(retrieve);
  const retrievering = ring(retrieve, 0.9, gold, 0.15);
  const retrievePath = new T.Group();
  cues.add(retrievePath);
  const retrieveDashes = path(retrievePath, gold);
  const fx = new T.Group();
  scene.add(fx);
  type Particle = { mesh: T.Mesh; v: T.Vector3; life: number; ttl: number };
  const particles: Particle[] = [];
  const dustGeo = new T.BoxGeometry(1, 1, 1);
  const particleBatch = new T.InstancedMesh(dustGeo, flat, 96);
  particleBatch.count = 0;
  particleBatch.frustumCulled = false;
  fx.add(particleBatch);
  let elapsed = 0,
    lastW = 0,
    lastH = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let environment: ReturnType<typeof createEnvironment> | null = null;
  const knockouts: { age: number; puff: T.Mesh; burst: boolean }[] = [];
  function resetKnockouts() {
    knockouts.forEach((k) => {
      scene.remove(k.puff);
      k.puff.geometry.dispose();
      (k.puff.material as T.Material).dispose();
    });
    knockouts.length = 0;
    players.forEach((m) => {
      m.root.scale.setScalar(1);
      m.body.scale.setScalar(1);
    });
  }
  function buildCity(index: number) {
    if (environment) {
      world.remove(environment.group);
      environment.dispose();
    }
    resetKnockouts();
    environment = createEnvironment(index);
    venueWeather = weather(index);
    const colors =
      venueWeather === "sunset"
        ? ["#8e89c1", "#f6baa1", "#ffe1a7"]
        : venueWeather === "rain"
          ? ["#617da5", "#9bb6cb", "#c8d8df"]
          : venueWeather === "snow"
            ? ["#819cc1", "#b4d0df", "#e1eceb"]
            : ["#1686e9", "#7bcded", "#d6eddf"];
    const gradient = skyContext.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, colors[0]!);
    gradient.addColorStop(0.62, colors[1]!);
    gradient.addColorStop(1, colors[2]!);
    skyContext.fillStyle = gradient;
    skyContext.fillRect(0, 0, 16, 512);
    skyTexture.needsUpdate = true;
    (scene.fog as T.Fog).color.set(colors[1]!);
    sun.color.set(
      venueWeather === "sunset"
        ? "#ffcf9c"
        : venueWeather === "rain"
          ? "#d7e6f1"
          : "#fff0cf",
    );
    sun.intensity =
      venueWeather === "rain" ? 1.1 : venueWeather === "snow" ? 1.7 : 2.4;
    const group = environment.group;
    world.add(group);
    city = index;
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    renderer.setPixelRatio(renderPixelRatio(w, h, devicePixelRatio));
    renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    camera.fov = framing(w, h).fov;
    camera.updateProjectionMatrix();
  }
  function burst(x: number, z: number, color: string, n = 9, height = 0.5) {
    if (reduce) n = 3;
    for (let i = 0; i < n; i++) {
      const mesh = new T.Mesh(dustGeo, mat(color));
      mesh.scale.setScalar(0.13 + Math.random() * 0.15);
      mesh.position.set(x, ground(x, z) + height, z);
      if (particles.length >= 96) particles.shift();
      particles.push({
        mesh,
        v: new T.Vector3(
          (Math.random() - 0.5) * 6,
          2 + Math.random() * 4,
          (Math.random() - 0.5) * 6,
        ),
        life: 0,
        ttl: 0.4 + Math.random() * 0.4,
      });
    }
  }
  return {
    draw(game: Game, dt: number) {
      resize();
      elapsed += Math.min(dt, 0.06);
      if (lastGame !== game) {
        resetKnockouts();
        // New cups can assign new kits even when the same city and player IDs recur.
        players.forEach((m) => {
          scene.remove(m.root);
          m.root.traverse((o) => {
            if (o instanceof T.InstancedMesh) o.dispose();
            if (o instanceof T.Mesh) {
              if (o.geometry !== cubeGeo && o.geometry !== circleGeo)
                o.geometry.dispose();
              const materials = Array.isArray(o.material)
                ? o.material
                : [o.material];
              materials.forEach((material) => {
                if (
                  material !== flat &&
                  ![...materialCache.values()].includes(
                    material as T.MeshLambertMaterial,
                  )
                )
                  material.dispose();
              });
            }
          });
        });
        players.length = 0;
        ballVisuals.length = 0;
        particles.length = 0;
        cameraReady = false;
        lastGame = game;
      }
      const cityIndex = game.route[game.round - 1]!;
      if (city !== cityIndex) {
        buildCity(cityIndex);
        ballVisuals.length = 0;
        cameraReady = false;
      }
      const hero = game.players[game.watch ?? 0] ?? game.players[0]!;
      if (watched !== hero.id) {
        cameraReady = false;
        watched = hero.id;
      }
      const desired = new T.Vector3(hero.x, ground(hero.x, hero.z), hero.z),
        yaw = hero.id === 0 ? game.yaw : Math.atan2(hero.dx, -hero.dz);
      if (!cameraReady || reduce) {
        follow.copy(desired);
        cameraYaw = yaw;
        cameraReady = true;
      } else {
        follow.lerp(desired, 1 - Math.exp(-Math.max(dt, 0) * 10));
        const delta = Math.atan2(
          Math.sin(yaw - cameraYaw),
          Math.cos(yaw - cameraYaw),
        );
        cameraYaw +=
          delta * (1 - Math.exp(-Math.max(dt, 0) * (hero.id === 0 ? 14 : 3)));
      }
      sun.position.set(hero.x - 22, ground(hero.x, hero.z) + 42, hero.z + 18);
      sun.target.position.set(hero.x, ground(hero.x, hero.z), hero.z);
      const landscape = lastW > lastH,
        forwardX = Math.sin(cameraYaw),
        forwardZ = -Math.cos(cameraYaw),
        view = framing(lastW, lastH),
        behind = view.behind;
      camera.position.set(
        follow.x - forwardX * behind,
        follow.y + view.eye,
        follow.z - forwardZ * behind,
      );
      camera.lookAt(
        follow.x + forwardX * view.ahead,
        follow.y + view.target,
        follow.z + forwardZ * view.ahead,
      );
      camera.updateMatrixWorld();
      const radius = game.radius;
      boundary.scale.set(radius, 1, radius);
      conformRing(boundaryCore, 0, 0, radius);
      conformRing(boundaryGlow, 0, 0, radius);
      const wallPositions = boundaryWall.geometry.getAttribute("position");
      const wallSource = (boundaryWall.userData.flatVertices ??=
        Float32Array.from(wallPositions.array)) as Float32Array;
      for (let i = 0; i < wallPositions.count; i++)
        wallPositions.setY(
          i,
          wallSource[i * 3 + 1]! +
            ground(
              wallSource[i * 3]! * radius,
              wallSource[i * 3 + 2]! * radius,
            ),
        );
      wallPositions.needsUpdate = true;
      boundaryWall.geometry.computeBoundingSphere();
      const goal = game.goal;
      goalVisual.visible = safeFootprint.visible = !!goal;
      if (goal) {
        goalVisual.position.set(goal.x, ground(goal.x, goal.z), goal.z);
        goalFrame.rotation.y = Math.atan2(goal.x, goal.z);
        const ca = Math.cos(goalFrame.rotation.y),
          sa = Math.sin(goalFrame.rotation.y),
          gy = ground(goal.x, goal.z);
        for (const child of goalFrame.children)
          if (child instanceof T.Mesh) {
            const base = (child.userData.baseY ??= child.position.y) as number;
            child.position.y =
              base +
              ground(
                goal.x + child.position.x * ca + child.position.z * sa,
                goal.z - child.position.x * sa + child.position.z * ca,
              ) -
              gy;
          }
        const nv = netGeo.getAttribute("position");
        for (let i = 0; i < nv.count; i++) {
          const x = netPoints[i * 3]!,
            z = netPoints[i * 3 + 2]!;
          nv.setY(
            i,
            netPoints[i * 3 + 1]! +
              ground(goal.x + x * ca + z * sa, goal.z - x * sa + z * ca) -
              gy,
          );
        }
        nv.needsUpdate = true;
        safeFootprint.position.set(goal.x, 0, goal.z);
        conformRing(safeRing, goal.x, goal.z);
        conformRing(safeGlow, goal.x, goal.z);
        conformRing(safeFill, goal.x, goal.z);
        goalBeacon.visible = goal.remaining <= 0;
        goalCountdown.forEach(
          (s, i) =>
            (s.visible =
              goal.remaining > 0 && i + 1 === Math.ceil(goal.remaining)),
        );
        (safeGlow.material as T.MeshBasicMaterial).opacity =
          0.28 + (reduce ? 0 : (Math.sin(elapsed * 2) + 1) * 0.07);
      }
      rain.visible = venueWeather === "rain";
      snow.visible = venueWeather === "snow";
      if (!reduce && (rain.visible || snow.visible)) {
        for (let i = 0; i < 160; i++) {
          const x =
            hero.x +
            ((i * 17.137) % 64) -
            32 +
            (snow.visible ? Math.sin(elapsed * 0.5 + i) * 0.6 : 0);
          const z = hero.z + ((i * 23.193) % 64) - 40;
          const y =
            ground(hero.x, hero.z) +
            2 +
            ((((i * 0.717 - elapsed * (rain.visible ? 18 : 1.6)) % 22) + 22) %
              22);
          snowPositions.set([x, y, z], i * 3);
          rainPositions.set([x, y, z, x - 0.15, y - 0.7, z + 0.06], i * 6);
        }
        rainGeo.getAttribute("position").needsUpdate = true;
        snowGeo.getAttribute("position").needsUpdate = true;
      } else if (reduce) {
        rain.visible = false;
        snow.visible = false;
      }

      const nearEdge = radius - Math.hypot(hero.x, hero.z) < 4;
      (boundaryCore.material as T.MeshBasicMaterial).color.set(
        nearEdge ? "#ffda39" : "#8dfaff",
      );
      for (let i = 0; i < 64; i++) {
        const angle = (i / 64) * Math.PI * 2;
        const wobble = reduce ? 0 : Math.sin(elapsed * 2 + i * 0.7);
        sparkTransform.position.set(
          Math.sin(angle) * radius,
          ground(Math.sin(angle) * radius, Math.cos(angle) * radius) +
            0.5 +
            (i % 4) * 0.48 +
            wobble * 0.17,
          Math.cos(angle) * radius,
        );
        sparkTransform.rotation.y = angle + elapsed * 0.5;
        sparkTransform.scale.set(0.11, 0.15 + (i % 3) * 0.08, 0.11);
        sparkTransform.updateMatrix();
        boundarySparks.setMatrixAt(i, sparkTransform.matrix);
      }
      boundarySparks.instanceMatrix.needsUpdate = true;

      game.players.forEach((p, i) => {
        if (!players[i]) {
          players[i] = mini(i, p.color, teams[p.team]?.accent ?? white);
          scene.add(players[i]!.root);
        }
        const m = players[i]!;
        const nearby = Math.hypot(p.x - hero.x, p.z - hero.z) < 30;
        m.root.traverse((o) => {
          if (o instanceof T.Mesh) o.castShadow = nearby;
        });
        m.root.visible = p.alive;
        if (!p.alive) {
          let k = knockouts[i];
          if (!k) {
            const puff = ring(scene, 0.9, p.color, 0.17);
            puff.position.set(p.x, ground(p.x, p.z) + 0.09, p.z);
            const material = puff.material as T.MeshBasicMaterial;
            material.transparent = true;
            k = knockouts[i] = { age: 0, puff, burst: false };
          }
          k.age += Math.max(0, dt);
          const progress = Math.min(1, k.age / 0.72);
          m.root.visible = progress < 1;
          m.root.position.set(
            p.x,
            ground(p.x, p.z) +
              (reduce
                ? Math.sin(progress * Math.PI) * 0.35
                : Math.sin(progress * Math.PI) * 1.8),
            p.z,
          );
          m.body.rotation.y =
            Math.atan2(-p.dx, -p.dz) + (reduce ? 0 : progress * Math.PI * 3);
          m.body.rotation.x = reduce ? 0 : -progress * 0.65;
          m.body.position.y = 0;
          const scale =
            progress < 0.45
              ? 1 + Math.sin((progress / 0.45) * Math.PI) * 0.18
              : Math.max(0, (1 - progress) / 0.55);
          m.body.scale.set(
            scale,
            scale * (1 + Math.sin(progress * Math.PI) * 0.15),
            scale,
          );
          m.arms.forEach((arm, j) => {
            arm.rotation.z = (j ? -1 : 1) * 1.6;
            arm.rotation.x = -0.5;
          });
          m.legs.forEach((leg, j) => {
            leg.rotation.x = (j ? 1 : -1) * 0.6;
          });
          m.ring.visible = false;
          m.shield.visible = false;
          k.puff.scale.setScalar(1 + progress * 2.8);
          (k.puff.material as T.MeshBasicMaterial).opacity =
            (1 - progress) * 0.85;
          k.puff.visible = progress < 1;
          if (progress > 0.45 && !k.burst) {
            burst(p.x, p.z, p.color, 24, 2.1);
            burst(p.x, p.z, white, 7, 1.8);
            k.burst = true;
          }
          return;
        }
        m.body.scale.setScalar(1);
        m.ring.visible = true;
        const backwards =
          p.id === 0 &&
          p.moving &&
          (p.x - m.root.position.x) * p.dx + (p.z - m.root.position.z) * p.dz <
            -0.0001;
        m.root.position.set(p.x, ground(p.x, p.z), p.z);
        m.body.rotation.y = Math.atan2(-p.dx, -p.dz);
        // Rotation maps local -Z to (dx,dz), also during chase and backpedal.
        const phase = elapsed * 15 + i;
        const run =
          p.moving && !reduce ? Math.sin(phase) * (backwards ? -0.5 : 0.85) : 0;
        if (game.events.some((e) => e.kind === "kick" && e.player === i))
          m.kickTime = 0;
        m.kickTime += Math.max(0, dt);
        const kick =
          m.kickTime < 0.36 ? Math.sin((m.kickTime / 0.36) * Math.PI) : 0;
        m.body.rotation.x = p.moving ? (backwards ? 0.07 : -0.12) : -0.025;
        m.body.position.y =
          p.moving && !reduce ? Math.abs(Math.sin(phase)) * 0.075 : 0;
        m.arms.forEach((v, j) => {
          v.rotation.x = run * (j ? 1 : -1) * 0.85 - kick * 0.35;
          v.rotation.z = (j ? -1 : 1) * (0.13 + kick * 0.18);
          m.elbows[j]!.rotation.x = 0.65 + Math.abs(run) * 0.35;
        });
        m.legs.forEach((v, j) => {
          const stride = run * (j ? -1 : 1);
          v.rotation.x = stride + (j ? kick * 1.5 : -kick * 0.2);
          m.knees[j]!.rotation.x = -Math.max(0, -stride) * 0.9 * (1 - kick);
        });
        m.shield.visible =
          p.shield ||
          p.ghost > 0 ||
          p.magnet > 0 ||
          p.freeze > 0 ||
          inGoal(game, p);
        (m.shield.material as T.MeshBasicMaterial).color.set(
          p.ghost > 0 ? "#d7b0ff" : p.magnet > 0 ? gold : "#78e9ff",
        );
        (m.ring.material as T.MeshBasicMaterial).color.set(
          p.id === hero.id ? gold : p.color,
        );
        const ringScale = p.id === hero.id ? 1.25 : 1;
        m.ring.scale.set(ringScale, ringScale, 1);
        conformRing(
          m.ring,
          p.x,
          p.z,
          p.id === hero.id ? 1.25 : 1,
          ground(p.x, p.z),
        );
        if (p.speed > 0 && p.moving && dt > 0 && Math.random() < 0.16)
          burst(p.x - p.dx, p.z - p.dz, p.color, 1);
        m.shield.rotation.y = elapsed;
      });
      game.balls.forEach((b, i) => {
        if (!balls[i]) {
          balls[i] = football();
          scene.add(balls[i]!);
          const danger = new T.Group();
          ring(danger, 0.66, "#ff5533", 0.11);
          for (let j = 0; j < 3; j++) {
            const trail = new T.Mesh(
              new T.ConeGeometry(0.17, 0.48, 3),
              new T.MeshBasicMaterial({ color: "#ff683a" }),
            );
            trail.rotation.x = -Math.PI / 2;
            trail.position.set(0, 0.07, 0.7 + j * 0.52);
            danger.add(trail);
          }
          scene.add(danger);
          ballDanger[i] = danger;
        }
        const m = balls[i]!;
        const visual =
          ballVisuals[i] ??
          (ballVisuals[i] = {
            holder: b.holder,
            release: 1,
            from: new T.Vector3(),
          });
        if (visual.holder === hero.id && b.holder === null) {
          visual.release = 0;
          visual.from.copy(m.position);
        }
        visual.holder = b.holder;
        m.visible = true;
        const owner = b.holder ?? b.owner;
        const teamColor =
          owner === null ? white : (game.players[owner]?.color ?? white);
        const owned = owner !== null;
        const shell = (
          m.getObjectByName("shell") as T.Mesh<
            T.BufferGeometry,
            T.MeshLambertMaterial
          >
        ).material;
        shell.color.set(teamColor);
        shell.emissive.set(teamColor).multiplyScalar(owned ? 0.14 : 0);
        m.children.forEach((child) => {
          if (child.name === "orange" || child.name === "rim") {
            child.visible = owned;
            if (child instanceof T.Mesh)
              (child.material as T.MeshBasicMaterial).color.set(
                child.name === "rim"
                  ? teamColor
                  : (teams[game.players[owner ?? 0]?.team ?? 0]?.accent ??
                      white),
              );
          }
        });
        ballDanger[i]!.visible = b.hot && b.owner !== hero.id;
        ballDanger[i]!.position.set(b.x, ground(b.x, b.z) + 0.025, b.z);
        ballDanger[i]!.rotation.y = Math.atan2(-b.vx, -b.vz);
        if (b.holder === hero.id) {
          const dribbleBob =
            hero.moving && !reduce
              ? Math.abs(Math.sin(elapsed * 13)) * 0.09
              : 0;
          const dribble = {
            x: hero.x - hero.dz * 1.02 + hero.dx * 0.85,
            z: hero.z + hero.dx * 1.02 + hero.dz * 0.85,
          };
          const radial = Math.hypot(dribble.x, dribble.z);
          const keepInside = Math.min(
            1,
            (game.radius - 0.43) / Math.max(0.001, radial),
          );
          m.position.set(
            dribble.x * keepInside,
            ground(dribble.x * keepInside, dribble.z * keepInside) +
              0.47 +
              dribbleBob,
            dribble.z * keepInside,
          );
          if (hero.moving && dt > 0) m.rotation.x += dt * 8;
        } else {
          visual.release = Math.min(1, visual.release + Math.max(0, dt) / 0.13);
          m.position.set(
            b.x,
            ground(b.x, b.z) + (b.holder !== null ? 0.65 : 0.45),
            b.z,
          );
          if (visual.release < 1)
            m.position.lerp(visual.from, 1 - visual.release);
        }
        m.scale.setScalar(b.giant ? 1.8 : 1);
        if (dt > 0) {
          m.rotation.x += b.vz * dt * 2;
          m.rotation.z -= b.vx * dt * 2;
        }
        if (b.hot && dt > 0 && Math.random() < 0.22)
          burst(b.x, b.z, b.giant ? "#ff681f" : gold, 1);
      });
      for (let i = game.balls.length; i < balls.length; i++) {
        balls[i]!.visible = false;
        ballDanger[i]!.visible = false;
      }
      game.cars.forEach((c, i) => {
        if (!cars[i]) {
          cars[i] = car();
          scene.add(cars[i]!);
          const w = new T.Group();
          const r = ring(w, 1.4, "#ff5333", 0.14);
          r.position.y = 0.08;
          const mark = label("!", white, "#e43a2b", 128);
          mark.position.y = 2.8;
          mark.scale.set(1.1, 0.7, 1);
          mark.name = "danger";
          w.add(mark);
          for (let n = 1; n <= 6; n++) {
            const countdown = label(String(n), ink, "#ffcf5a", 128);
            countdown.name = `countdown${n}`;
            countdown.position.y = 2.8;
            countdown.scale.set(1.1, 0.7, 1);
            countdown.visible = false;
            w.add(countdown);
          }
          const frozen = label("ICE", ink, "#9ceaff", 96);
          frozen.name = "ice";
          frozen.position.y = 2.8;
          frozen.scale.set(1.5, 0.7, 1);
          w.add(frozen);
          for (let j = 0; j < 4; j++) {
            const lane = new T.Mesh(
              new T.ConeGeometry(0.26, 0.72, 3),
              new T.MeshBasicMaterial({ color: "#ff5436" }),
            );
            lane.rotation.x = -Math.PI / 2;
            lane.position.set(0, 0.09, -2 - j * 1.2);
            w.add(lane);
          }
          scene.add(w);
          carWarnings[i] = w;
        }
        const m = cars[i]!;
        m.visible = true;
        m.traverse((o) => {
          if (o instanceof T.Mesh)
            o.castShadow = Math.hypot(c.x - hero.x, c.z - hero.z) < 30;
        });
        m.position.set(c.x, ground(c.x, c.z), c.z);
        m.rotation.y = Math.atan2(-c.dx, -c.dz);
        const w = carWarnings[i]!;
        w.position.set(c.x, ground(c.x, c.z), c.z);
        w.rotation.y = m.rotation.y;
        const frozen = game.ice > 0;
        const safe = frozen || c.warning > 0;
        const carColor = frozen ? "#73dcff" : safe ? "#ffc34d" : "#ff3d32";
        (
          (m.getObjectByName("carBody") as T.InstancedMesh)
            .material as T.MeshLambertMaterial
        ).color.set(carColor);
        w.visible = true;
        w.children.forEach((o) => {
          if (o.name === "danger") o.visible = !safe;
          else if (o.name === "ice") o.visible = frozen;
          else if (o.name.startsWith("countdown"))
            o.visible =
              !frozen &&
              c.warning > 0 &&
              o.name === `countdown${Math.min(6, Math.ceil(c.warning))}`;
          else if (o instanceof T.Mesh)
            (o.material as T.MeshBasicMaterial).color.set(carColor);
        });
        w.scale.setScalar(1 + Math.sin(elapsed * 12) * 0.08);
        if (c.warning <= 0 && dt > 0 && Math.random() < 0.08)
          burst(c.x - c.dx, c.z - c.dz, "#e6f2dd", 2);
      });
      for (let i = game.cars.length; i < cars.length; i++) {
        cars[i]!.visible = false;
        carWarnings[i]!.visible = false;
      }
      game.pickups.forEach((p, i) => {
        if (!pickups[i]) {
          const g = new T.Group();
          scene.add(g);
          pickups[i] = g;
        }
        const g = pickups[i]!;
        g.visible = Math.hypot(p.x - hero.x, p.z - hero.z) < 52;
        if (g.userData.kind !== p.kind) {
          g.traverse((o) => {
            if (o instanceof T.Sprite) {
              o.material.map?.dispose();
              o.material.dispose();
            }
            if (o instanceof T.Mesh) {
              if (o instanceof T.InstancedMesh) o.dispose();
              if (o.geometry !== cubeGeo && o.geometry !== circleGeo)
                o.geometry.dispose();
              const material = o.material as T.Material;
              if (
                material !== flat &&
                ![...materialCache.values()].includes(
                  material as T.MeshLambertMaterial,
                )
              )
                material.dispose();
            }
          });
          g.clear();
          g.userData.kind = p.kind;
          if (p.kind === "gift") {
            box(g, gold, 0, 0.6, 0, 0.8, 0.8, 0.8);
            box(g, white, 0, 0.61, 0, 0.17, 0.83, 0.83);
            box(g, white, 0, 0.61, 0, 0.83, 0.83, 0.17);
            box(g, "#ff863a", 0, 1.05, 0, 0.4, 0.15, 0.35);
            ring(g, 0.75, gold, 0.08);
          } else {
            box(g, "#ef5043", 0, 0.17, 0, 1, 0.27, 1);
            box(g, ink, 0, 0.33, 0, 0.6, 0.08, 0.6);
            for (const x of [-0.3, 0.3])
              for (const z of [-0.3, 0.3]) {
                const spike = new T.Mesh(
                  new T.ConeGeometry(0.13, 0.4, 4),
                  mat("#f3e9c5"),
                );
                spike.position.set(x, 0.47, z);
                g.add(spike);
              }
            const trapRing = ring(g, 1.05, "#ff5333", 0.15);
            trapRing.name = "trapRing";
            const danger = label("!", white, "#d93632", 96);
            danger.name = "trapWarning";
            danger.position.y = 1.65;
            danger.scale.set(0.65, 0.5, 1);
            g.add(danger);
          }
        }
        g.traverse((o) => {
          if (o instanceof T.Mesh) o.castShadow = false;
        });
        if (
          p.kind === "trap" &&
          (p.arm ?? 0) > 0 &&
          g.userData.dropKey !== `${p.x}:${p.z}`
        ) {
          g.userData.dropKey = `${p.x}:${p.z}`;
          burst(p.x, p.z, gold, 6, 0.35);
        }
        if (p.kind === "trap") {
          const arming = (p.arm ?? 0) > 0;
          const trapRing = g.getObjectByName("trapRing") as T.Mesh;
          (trapRing.material as T.MeshBasicMaterial).color.set(
            arming ? "#ffce49" : "#ff473b",
          );
          trapRing.visible = !arming || Math.sin(elapsed * 14) > -0.25;
          const warning = g.getObjectByName("trapWarning");
          if (warning) warning.visible = !arming;
          g.scale.setScalar(
            arming ? 0.65 + Math.abs(Math.sin(elapsed * 8)) * 0.15 : 1,
          );
        } else g.scale.setScalar(1.55);
        g.position.set(
          p.x,
          ground(p.x, p.z) +
            0.08 +
            (p.kind === "gift" && !reduce
              ? Math.sin(elapsed * 3 + i) * 0.13
              : 0),
          p.z,
        );
        if (p.kind === "gift" && !reduce) g.rotation.y = elapsed;
      });
      for (let i = game.pickups.length; i < pickups.length; i++)
        pickups[i]!.visible = false;
      const you = game.players[0];
      aimGroup.visible =
        !!you?.alive && !inGoal(game, you) && you.ball !== null;
      retrieve.visible = !!you?.alive && you.ball === null;
      retrievePath.visible = retrieve.visible;
      if (you?.alive) {
        if (you.ball !== null) {
          const d = aim(game);
          aimGroup.rotation.y = Math.atan2(-d.x, -d.z);
          // Match the launch ray and hot-ball travel, stopping at an assisted rival or boundary.
          aimGroup.position.set(you.x, 0, you.z);
          const giant = you.armed === "thunder";
          let length = kickRange(giant);
          for (const p of game.players) {
            const along = (p.x - you.x) * d.x + (p.z - you.z) * d.z;
            const across = Math.abs((p.x - you.x) * d.z - (p.z - you.z) * d.x);
            if (p.id !== 0 && p.alive && along > 1.4 && across < 0.95)
              length = Math.min(length, along);
          }
          const radial = you.x * d.x + you.z * d.z;
          length = Math.min(
            length,
            -radial +
              Math.sqrt(
                Math.max(
                  0,
                  radial * radial +
                    (game.radius - 0.43) ** 2 -
                    you.x ** 2 -
                    you.z ** 2,
                ),
              ),
          );
          aimTip.visible = length > 1.8;
          aimDashes.forEach((dash, j) => {
            const distance = 1.85 + j * 1.05;
            dash.parent!.visible = distance < length - 0.8;
            dash.parent!.position.z = -distance;
            dash.parent!.position.y = ground(
              you.x + d.x * distance,
              you.z + d.z * distance,
            );
          });
          const tipDistance = Math.max(1.8, length - 0.4);
          aimTip.position.z = -tipDistance;
          aimTip.position.y = ground(
            you.x + d.x * tipDistance,
            you.z + d.z * tipDistance,
          );
        }
        const target = you.ball === null ? freeBall(game, you) : undefined;
        retrieve.visible = !!target;
        retrievePath.visible = !!target;
        if (target) {
          retrieve.position.set(
            target.x,
            ground(target.x, target.z) + 0.02,
            target.z,
          );
          const retrievalScale =
            1 + (reduce ? 0 : Math.sin(elapsed * 5) * 0.06);
          retrievering.scale.set(retrievalScale, retrievalScale, 1);
          conformRing(
            retrievering,
            target.x,
            target.z,
            retrievering.scale.x,
            ground(target.x, target.z),
          );
          retrievePath.position.set(you.x, 0, you.z);
          const next = target;
          retrievePath.rotation.y = Math.atan2(you.x - next.x, you.z - next.z);
          const length = Math.hypot(next.x - you.x, next.z - you.z);
          retrieveDashes.forEach((dash, j) => {
            const distance = 1.5 + j * 0.95;
            dash.parent!.visible = distance < length - 0.85;
            dash.parent!.position.z = -distance;
            const ratio = distance / Math.max(0.001, length);
            dash.parent!.position.y = ground(
              you.x + (next.x - you.x) * ratio,
              you.z + (next.z - you.z) * ratio,
            );
          });
        }
      }

      for (const e of game.events) {
        if (e.kind === "kick") burst(e.x, e.z, gold, 10);
        else if (e.kind === "power") burst(e.x, e.z, "#75efff", 20);
        else if (e.kind === "pickup" || e.kind === "steal")
          burst(e.x, e.z, gold, 10);
        else if (e.kind === "trap") burst(e.x, e.z, "#ff5533", 14);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]!;
        p.life += Math.min(dt, 0.06);
        if (p.life > p.ttl) {
          particles.splice(i, 1);
          continue;
        }
        p.mesh.position.addScaledVector(p.v, dt);
        p.v.y -= dt * 13;
        p.mesh.rotation.x += dt * 4;
        p.mesh.rotation.z += dt * 3;
        p.mesh.scale.setScalar(Math.max(0.01, (1 - p.life / p.ttl) * 0.23));
      }
      particleBatch.count = particles.length;
      particles.forEach((p, i) => {
        p.mesh.updateMatrix();
        particleBatch.setMatrixAt(i, p.mesh.matrix);
        particleBatch.setColorAt(
          i,
          (p.mesh.material as T.MeshLambertMaterial).color,
        );
      });
      particleBatch.instanceMatrix.needsUpdate = true;
      if (particleBatch.instanceColor)
        particleBatch.instanceColor.needsUpdate = true;
      if (elapsed - lastShadow > 1 / 12 || dt === 0) {
        renderer.shadowMap.needsUpdate = true;
        lastShadow = elapsed;
      }
      // Screen-edge beacons keep cars behind the child and safe retrieval targets trackable.
      edgeCues.forEach((s) => (s.visible = false));
      const safeBall = hero.ball === null ? freeBall(game, hero) : undefined;
      const slots = [
        game.players[0]?.alive ? safeBall : undefined,
        ...game.cars
          .filter((c) => c.warning <= 0 && game.ice <= 0)
          .slice(0, 3)
          .map((c) =>
            Math.hypot(c.x - hero.x, c.z - hero.z) < 18 ? c : undefined,
          ),
      ];
      const top = landscape ? 92 : Math.min(225, lastH * 0.38),
        bottom = lastH - (landscape ? 44 : Math.min(208, lastH * 0.285));
      const occupied: { x: number; y: number }[] = [];
      slots.forEach((target, i) => {
        if (!target || !hero.alive) return;
        const cameraSpace = new T.Vector3(target.x, 1, target.z).applyMatrix4(
          camera.matrixWorldInverse,
        );
        const behindCamera = cameraSpace.z > -0.1;
        const v = new T.Vector3(target.x, 1, target.z).project(camera),
          px = behindCamera
            ? lastW / 2 +
              Math.max(
                -lastW * 0.35,
                Math.min(lastW * 0.35, cameraSpace.x * 12),
              )
            : ((v.x + 1) * lastW) / 2,
          py = behindCamera ? bottom : ((1 - v.y) * lastH) / 2;
        if (v.z < 1 && px > 35 && px < lastW - 35 && py > top && py < bottom)
          return;
        const sprite = edgeCues[i]!;
        sprite.visible = true;
        let x = Math.max(34, Math.min(lastW - 34, px)),
          y = Math.max(top, Math.min(Math.max(top + 20, bottom), py));
        for (const previous of occupied)
          if (Math.abs(previous.x - x) < 61 && Math.abs(previous.y - y) < 25) {
            x = Math.max(
              34,
              Math.min(lastW - 34, x + (x < lastW / 2 ? 64 : -64)),
            );
            if (Math.abs(previous.x - x) < 61) y -= 25;
          }
        if (landscape && y > lastH * 0.58)
          x = Math.max(165, Math.min(lastW - 250, x));
        occupied.push({ x, y });
        sprite.position.copy(
          new T.Vector3(
            (x / lastW) * 2 - 1,
            1 - (y / lastH) * 2,
            0.6,
          ).unproject(camera),
        );
        const distance = camera.position.distanceTo(sprite.position),
          height =
            2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * distance;
        const labelWidth = i === 0 ? 50 : i < 4 ? 62 : 56;
        sprite.scale.set(
          (height * labelWidth) / lastH,
          (height * 21) / lastH,
          1,
        );
      });
      renderer.render(scene, camera);
    },
    dispose() {
      resetKnockouts();
      if (environment) {
        world.remove(environment.group);
        environment.dispose();
      }
      const geometries = new Set<T.BufferGeometry>();
      const materials = new Set<T.Material>();
      scene.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
        if (
          o instanceof T.Mesh ||
          o instanceof T.LineSegments ||
          o instanceof T.Points
        ) {
          geometries.add(o.geometry);
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            materials.add(m);
        }
        if (o instanceof T.Sprite) materials.add(o.material);
      });
      for (const g of geometries)
        if (g !== cubeGeo && g !== circleGeo) g.dispose();
      for (const m of materials) {
        if (m instanceof T.SpriteMaterial) m.map?.dispose();
        if (
          m !== flat &&
          ![...materialCache.values()].includes(m as T.MeshLambertMaterial)
        )
          m.dispose();
      }
      skyTexture.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}

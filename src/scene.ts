import {
  BALL_RADIUS,
  BALL_MODEL_RADIUS,
  ballRenderScale,
} from "./visual-scale.ts";
import { cel } from "./cel.ts";
import { reactionPose, type Reaction } from "./comedy.ts";
import { comicEffects } from "./effects.ts";
import { createSky } from "./sky.ts";
import { advanceGait, gait } from "./motion.ts";
import * as T from "three";
import { handShots } from "./hand-shots.ts";
import { makeAthlete } from "./athlete.ts";
import { makeGift } from "./gift.ts";
import { wreckVisuals } from "./wreck.ts";
import { makeVehicle, preserveVehicleSlots } from "./vehicles.ts";
import { aerialVisuals } from "./aerial.ts";
import { framing, renderPixelRatio, renderBudget } from "./framing.ts";
import { createEnvironment } from "./environment.ts";
import {
  aim,
  playerScale,
  kickRange,
  freeBall,
  inGoal,
  GOAL_RADIUS,
  type Game,
} from "./game.ts";
import { teams } from "./cities.ts";
import { conformRing } from "./field-surface.ts";
import { contactMaterial, contactShadow, placeContact, athleteShadows } from "./ground-contact.ts";
import { ground, weather, type Weather } from "./field.ts";

type Mini = {
  root: T.Group;
  body: T.Group;
  arms: T.Bone[];
  raiseHands: ReturnType<typeof makeAthlete>["raiseHands"];
  legs: T.Bone[];
  shield: T.Mesh;
  ring: T.Mesh;
  contact: T.Mesh;
  animate: (
    phase: number,
    moving: boolean,
    kick: number,
    backwards: boolean,
    intensity: number,
  ) => void;
  kickTime: number;
  pose: ReturnType<typeof gait>;
};
const ink = "#0e2336",
  white = "#ffffff",
  gold = "#ffcb55";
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
function label(text: string, color = white, bg = "transparent", size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = size;
  const c = canvas.getContext("2d")!;
  if (bg !== "transparent") {
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(4, 8, 248, size - 16, 10);
    c.fill();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `700 ${size * 0.63}px system-ui,sans-serif`;
  c.strokeStyle = ink;
  c.lineWidth = size * 0.075;
  c.lineJoin = "round";
  if (bg === "transparent") c.strokeText(text, 128, size * 0.53);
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
function mini(id: number, color: string, accent: string, contactMat: T.MeshBasicMaterial): Mini {
  const root = new T.Group();
  const { body, arms, legs, animate, raiseHands } = makeAthlete(
    id,
    color,
    accent,
  );
  root.add(body);
  body.rotation.order = "YXZ";
  root.userData.kit = color + accent;
  const shadow = contactShadow(contactMat);
  root.add(shadow);
  const r = ring(
    root,
    id === 0 ? 0.98 : 0.7,
    id === 0 ? gold : color,
    id === 0 ? 0.054 : 0.038,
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
    raiseHands,
    legs,
    animate,
    shield,
    ring: r,
    contact: shadow,
    kickTime: 1,
    pose: gait(id),
  };
}
function football() {
  const g = new T.Group();
  const geo = new T.IcosahedronGeometry(BALL_MODEL_RADIUS, 2);
  const shell = new T.Mesh(
    geo,
    cel(new T.MeshLambertMaterial({ color: white })),
  );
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
      cel(new T.MeshLambertMaterial({ color: colored ? white : "#14243c" })),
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
  const aerial = aerialVisuals(scene);
  const wrecks = wreckVisuals(scene);
  const previousCars: Game["cars"] = [];
  const sky = createSky(scene);
  scene.fog = new T.Fog("#c8d9d7", 110, 338);
  scene.add(new T.HemisphereLight("#dceafa", "#647956", 1.6));
  const sun = new T.DirectionalLight("#ffdfae", 3.0);
  sun.position.set(-32, 38, 13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.far = 160;
  sun.shadow.normalBias = 0.06;
  sun.shadow.bias = -0.00035;
  // A cool skylight on the shaded side reveals windscreens and kit folds.
  const bounce = new T.DirectionalLight("#d0e5ff", 0.94);
  bounce.position.set(12, 9, -18);
  scene.add(sun, sun.target, bounce);
  let venueWeather: Weather = "clear";
  const camera = new T.PerspectiveCamera(55, 1, 0.1, 360);
  const follow = new T.Vector3();
  let cameraYaw = 0;
  let cameraReady = false;
  let followScale = 1;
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
  // A shared badge briefly marks actual rival purchases, without adding HUD text.
  const powerCanvas = document.createElement("canvas");
  powerCanvas.width = powerCanvas.height = 96;
  const powerContext = powerCanvas.getContext("2d")!;
  powerContext.fillStyle = "#071a2d";
  powerContext.beginPath();
  powerContext.arc(48, 48, 44, 0, Math.PI * 2);
  powerContext.fill();
  powerContext.strokeStyle = "#ffc76a";
  powerContext.lineWidth = 3;
  powerContext.stroke();
  powerContext.fillStyle = "#ffc76a";
  powerContext.beginPath();
  powerContext.moveTo(54, 15);
  powerContext.lineTo(28, 53);
  powerContext.lineTo(45, 53);
  powerContext.lineTo(39, 81);
  powerContext.lineTo(69, 41);
  powerContext.lineTo(51, 41);
  powerContext.closePath();
  powerContext.fill();
  const powerTexture = new T.CanvasTexture(powerCanvas);
  powerTexture.colorSpace = T.SRGBColorSpace;
  const powerMaterial = new T.SpriteMaterial({
    map: powerTexture,
    sizeAttenuation: false,
    depthWrite: false,
  });
  const powerBadges: T.Sprite[] = [];
  const powerBadgeUntil: number[] = [];
  const world = new T.Group();
  scene.add(world);
  let city = -1;
  let lastGame: Game | null = null;
  const playerContactMaterial = contactMaterial();
  const players: Mini[] = [],
    balls: T.Group[] = [],
    ballDanger: T.Group[] = [],
    cars: T.Group[] = [],
    carWarnings: T.Group[] = [],
    gifts: T.Group[] = [],
    traps: T.Group[] = [];
  let giftTemplate: T.Group | undefined;
  const pickupSlots = new Map<Game["pickups"][number], T.Group>();
  const rollAxis = new T.Vector3();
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
  function makeGoal() {
    const goalVisual = new T.Group();
    scene.add(goalVisual);
    const goalFrame = new T.Group();
    goalVisual.add(goalFrame);
    const postMaterial = new T.MeshStandardMaterial({
      color: "#f7f5e9",
      metalness: 0.28,
      roughness: 0.38,
    });
    const pole = (a: T.Vector3, b: T.Vector3, r = 0.1) => {
      const length = a.distanceTo(b),
        mesh = new T.Mesh(
          new T.CylinderGeometry(r, r, length, 10),
          postMaterial,
        );
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      goalFrame.add(mesh);
    };
    for (const x of [-4.4, 4.4]) {
      pole(new T.Vector3(x, 0, 2.5), new T.Vector3(x, 3.8, 2.5));
      pole(new T.Vector3(x, 0, 4.7), new T.Vector3(x, 3.2, 4.7), 0.055);
      pole(new T.Vector3(x, 3.8, 2.5), new T.Vector3(x, 3.2, 4.7), 0.055);
      pole(new T.Vector3(x, 0.05, 2.5), new T.Vector3(x, 0.05, 4.7), 0.055);
    }
    pole(new T.Vector3(-4.4, 3.8, 2.5), new T.Vector3(4.4, 3.8, 2.5));
    pole(new T.Vector3(-4.4, 3.2, 4.7), new T.Vector3(4.4, 3.2, 4.7), 0.055);
    const netPoints: number[] = [];
    for (let x = -4.4; x <= 4.41; x += 0.4) {
      netPoints.push(x, 0, 4.7, x, 3.2, 4.7);
      netPoints.push(x, 3.2, 4.7, x, 3.8, 2.5);
    }
    for (let y = 0.0; y <= 3.21; y += 0.4) {
      netPoints.push(-4.4, y, 4.7, 4.4, y, 4.7);
      for (const x of [-4.4, 4.4])
        netPoints.push(x, y, 4.7, x, (y * 3.8) / 3.2, 2.5);
    }
    for (let z = 2.5; z <= 4.71; z += 0.4) {
      const top = 3.8 - ((z - 2.5) * 0.6) / 2.2;
      netPoints.push(-4.4, top, z, 4.4, top, z);
      for (const x of [-4.4, 4.4]) netPoints.push(x, 0, z, x, top, z);
    }
    const netGeo = new T.BufferGeometry();
    netGeo.setAttribute("position", new T.Float32BufferAttribute(netPoints, 3));
    const net = new T.LineSegments(
      netGeo,
      new T.LineBasicMaterial({
        color: "#f3f1df",
        transparent: true,
        opacity: 0.32,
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
    return {
      goalVisual,
      goalFrame,
      netGeo,
      netPoints,
      safeFootprint,
      safeRing,
      safeGlow,
      safeFill,
      goalBeacon,
      goalCountdown,
    };
  }
  const goals = Array.from({ length: 3 }, () => makeGoal());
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
      const fill = new T.Mesh(
        new T.PlaneGeometry(0.115, 0.61),
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        }),
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.055;
      fill.scale.setScalar(1 - i / 36);
      dash.add(fill);
      parent.add(dash);
      segments.push(fill);
    }
    return segments;
  };
  const aimDashes = path(aimGroup, white);
  const carTarget = ring(scene, 2.1, "#ffe294", 0.1);
  carTarget.visible = false;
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
  const comics = comicEffects(fx);
  const drawHands = handShots(fx, football);
  let victoryStart = -1;
  type Particle = { mesh: T.Mesh; v: T.Vector3; life: number; ttl: number };
  const particles: Particle[] = [];
  const dustGeo = new T.SphereGeometry(0.7, 5, 4);
  const particleBatch = new T.InstancedMesh(dustGeo, flat, 96);
  particleBatch.count = 0;
  particleBatch.frustumCulled = false;
  fx.add(particleBatch);
  let elapsed = 0,
    lastW = 0,
    lastH = 0;
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let environment: ReturnType<typeof createEnvironment> | null = null;
  const gagCenter = new T.Vector3();
  const knockouts: {
    age: number;
    puff: T.Mesh;
    burst: boolean;
    kind: Reaction;
  }[] = [];
  function resetKnockouts() {
    comics.reset();
    victoryStart = -1;
    knockouts.forEach((k) => {
      scene.remove(k.puff);
      k.puff.geometry.dispose();
      (k.puff.material as T.Material).dispose();
    });
    knockouts.length = 0;
    players.forEach((m) => {
      m.root.scale.setScalar(1);
      m.body.scale.setScalar(1);
      m.body.rotation.set(0, 0, 0);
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
            : ["#327baa", "#9ec8db", "#e3e9df"];
    sky.setVenue(colors, venueWeather, index);
    (scene.fog as T.Fog).color.set(colors[1]!);
    sun.color.set(
      venueWeather === "sunset"
        ? "#ffcf9c"
        : venueWeather === "rain"
          ? "#d7e6f1"
          : "#ffe1b4",
    );
    sun.intensity =
      venueWeather === "rain" ? 1.5 : venueWeather === "snow" ? 2.2 : 3.0;
    const group = environment.group;
    world.add(group);
    city = index;
  }
  const budget = renderBudget();
  let lastScale = 1;
  function resize(scale: number) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w === lastW && h === lastH && lastScale === scale) return;
    lastScale = scale;
    lastW = w;
    lastH = h;
    renderer.setDrawingBufferSize(
      w,
      h,
      renderPixelRatio(w, h, devicePixelRatio) * scale,
    );
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    camera.fov = framing(w, h).fov;
    camera.updateProjectionMatrix();
  }
  function burst(x: number, z: number, color: string, n = 9, height = 0.5) {
    if (motionPreference.matches) n = 3;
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
      const reduce = motionPreference.matches;
      resize(budget(document.hidden ? 0 : dt));
      elapsed += Math.min(dt, 0.06);
      if (lastGame !== game) {
        resetKnockouts();
        while (powerBadges.length < game.players.length) {
          const sprite = new T.Sprite(powerMaterial);
          sprite.visible = false;
          scene.add(sprite);
          powerBadges.push(sprite);
          powerBadgeUntil.push(0);
        }
        powerBadgeUntil.fill(0);
        powerBadges.forEach((badge) => {
          badge.visible = false;
        });
        // New cups can assign new kits even when the same city and player IDs recur.
        players.forEach((m) => {
          scene.remove(m.root);
          const releasedRigs = new Set<T.Skeleton>();
          m.root.traverse((o) => {
            if (o instanceof T.InstancedMesh) o.dispose();
            if (o instanceof T.Mesh) {
              if (o instanceof T.SkinnedMesh && !releasedRigs.has(o.skeleton)) {
                releasedRigs.add(o.skeleton);
                o.skeleton.dispose();
              }
              for (const m of Array.isArray(o.material)
                ? o.material
                : [o.material])
                if (m !== playerContactMaterial && "map" in m)
                  (m as T.MeshStandardMaterial).map?.dispose();
              if (o.geometry !== cubeGeo && o.geometry !== circleGeo)
                o.geometry.dispose();
              const materials = Array.isArray(o.material)
                ? o.material
                : [o.material];
              materials.forEach((material) => {
                if (
                  material !== flat &&
                  material !== playerContactMaterial &&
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
        followScale = playerScale(hero);
        watched = hero.id;
      }
      followScale = T.MathUtils.lerp(
        followScale,
        playerScale(hero),
        reduce ? 1 : 1 - Math.exp(-Math.max(0, dt) * 8),
      );
      const framingScale = 0.6 + followScale * 0.4;
      const desired = new T.Vector3(hero.x, ground(hero.x, hero.z), hero.z),
        yaw = hero.id === 0 ? game.yaw : Math.atan2(hero.dx, -hero.dz);
      if (!cameraReady || reduce || follow.distanceToSquared(desired) > 144) {
        follow.copy(desired);
        cameraYaw = yaw;
        cameraReady = true;
      } else {
        // Track travel tightly in XZ. Dampen the slope separately so small
        // changes in height or forward speed do not bounce the camera.
        const oldY = follow.y;
        follow.lerp(desired, 1 - Math.exp(-dt * 20));
        follow.y = T.MathUtils.lerp(oldY, desired.y, 1 - Math.exp(-dt * 7));
        const delta = Math.atan2(
          Math.sin(yaw - cameraYaw),
          Math.cos(yaw - cameraYaw),
        );
        cameraYaw +=
          delta * (1 - Math.exp(-Math.max(dt, 0) * (hero.id === 0 ? 14 : 3)));
      }
      sun.position.set(hero.x - 32, ground(hero.x, hero.z) + 38, hero.z + 13);
      sun.target.position.set(hero.x, ground(hero.x, hero.z), hero.z);
      const landscape = lastW > lastH,
        forwardX = Math.sin(cameraYaw),
        forwardZ = -Math.cos(cameraYaw),
        view = framing(lastW, lastH),
        behind = view.behind * 0.7 * framingScale;
      camera.position.set(
        follow.x - forwardX * behind - forwardZ * 1.65,
        follow.y + view.eye * 0.8 * framingScale,
        follow.z - forwardZ * behind + forwardX * 1.65,
      );
      camera.lookAt(
        follow.x + forwardX * view.ahead - forwardZ * 1.65,
        follow.y + view.target * followScale,
        follow.z + forwardZ * view.ahead + forwardX * 1.65,
      );
      camera.updateMatrixWorld();
      sky.update(camera, dt, reduce);
      const radius = game.radius;
      if (boundary.userData.radius !== radius) {
        boundary.userData.radius = radius;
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
      }
      goals.forEach((visual, index) => {
        const {
          goalVisual,
          goalFrame,
          netGeo,
          netPoints,
          safeFootprint,
          safeRing,
          safeGlow,
          safeFill,
          goalBeacon,
          goalCountdown,
        } = visual;
        const goal = game.goals[index];

        goalVisual.visible = safeFootprint.visible = !!goal;
        if (goal) {
          if (
            goalVisual.position.x !== goal.x ||
            goalVisual.position.z !== goal.z ||
            !goalVisual.userData.placed
          ) {
            goalVisual.userData.placed = true;
            goalVisual.position.set(goal.x, ground(goal.x, goal.z), goal.z);
            goalFrame.rotation.y = Math.atan2(goal.x, goal.z);
            const ca = Math.cos(goalFrame.rotation.y),
              sa = Math.sin(goalFrame.rotation.y),
              gy = ground(goal.x, goal.z);
            for (const child of goalFrame.children)
              if (child instanceof T.Mesh) {
                const base = (child.userData.baseY ??=
                  child.position.y) as number;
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
          }
          goalBeacon.visible = goal.remaining <= 0;
          goalCountdown.forEach(
            (s, i) =>
              (s.visible =
                goal.remaining > 0 && i + 1 === Math.ceil(goal.remaining)),
          );
          (safeGlow.material as T.MeshBasicMaterial).opacity =
            0.28 + (reduce ? 0 : (Math.sin(elapsed * 2) + 1) * 0.07);
        }
      });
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
          players[i] = mini(i, p.color, teams[p.team]?.accent ?? white, playerContactMaterial);
          scene.add(players[i]!.root);
        }
        const m = players[i]!;
        // Hysteresis keeps shadows stable at the limit and avoids traversing
        // all sixteen articulated rigs every frame.
        const distance = Math.hypot(p.x - hero.x, p.z - hero.z);
        const nearby = distance < (m.root.userData.nearby ? 33 : 29);
        if (m.root.userData.nearby !== nearby) {
          m.root.userData.nearby = nearby;
          athleteShadows(m.body, nearby);
        }
        m.root.visible = p.alive;
        if (!p.alive) {
          let k = knockouts[i];
          if (!k) {
            const puff = ring(scene, 0.9, p.color, 0.17);
            puff.position.set(p.x, ground(p.x, p.z) + 0.09, p.z);
            const material = puff.material as T.MeshBasicMaterial;
            material.transparent = true;
            k = knockouts[i] = {
              age: 0,
              puff,
              burst: false,
              kind: p.outBy ?? (p.lifted ? "plane" : "ball"),
            };
            comics.spawn("impact", p.x, ground(p.x, p.z) + 2.6, p.z);
          }
          if (!k.puff.visible) return;
          k.age += Math.max(0, dt);
          const gag = reactionPose(k.age, k.kind, reduce);
          const progress = gag.t;
          m.root.visible = progress < 1;
          m.root.position.set(p.x, ground(p.x, p.z), p.z);
          m.body.rotation.set(
            gag.pitch,
            Math.atan2(-p.dx, -p.dz) + gag.spin,
            gag.roll,
            "YXZ",
          );
          m.body.scale.setScalar(gag.scale);
          gagCenter.set(0, 1.1 * gag.scale, 0).applyEuler(m.body.rotation);
          m.body.position.set(
            -gagCenter.x,
            gag.height + 1.1 - gagCenter.y,
            -gagCenter.z,
          );
          // Reset the underlying rig before the comic override: knees and elbows
          // must not freeze in the last running pose.
          m.animate(0, false, 0, false, 0);
          m.arms.forEach((arm, j) => {
            arm.rotation.z = (j ? 1 : -1) * gag.arms;
            arm.rotation.x =
              !reduce && k.kind === "plane"
                ? Math.sin(k.age * 26 + j * 2) * 0.7
                : -0.6;
          });
          m.legs.forEach((leg, j) => {
            leg.rotation.x = (j ? 1 : -1) * gag.legs;
            leg.rotation.z = (j ? 1 : -1) * 0.24;
          });
          m.ring.visible = false;
          m.contact.visible = false;
          m.shield.visible = false;
          const puffScale = 1 + progress * 2.8;
          k.puff.scale.set(puffScale, puffScale, 1);
          conformRing(k.puff, p.x, p.z, puffScale, ground(p.x, p.z));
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
        const scale = T.MathUtils.lerp(
          m.body.scale.x,
          playerScale(p),
          reduce ? 1 : 1 - Math.exp(-Math.max(0, dt) * 10),
        );
        m.body.scale.setScalar(scale);
        m.body.position.set(0, 0, 0);
        m.body.rotation.x = m.body.rotation.z = 0;
        m.ring.visible = true;
        m.contact.visible = true;
        const pose = m.pose;
        advanceGait(
          pose,
          p.x - m.root.position.x,
          p.z - m.root.position.z,
          p.dx,
          p.dz,
          dt,
          p.moving,
        );
        m.root.position.set(p.x, ground(p.x, p.z), p.z);
        m.body.rotation.y = Math.atan2(-p.dx, -p.dz);
        if (game.events.some((e) => e.kind === "kick" && e.player === i))
          m.kickTime = 0;
        m.kickTime += dt;
        // A short strike followed by a longer relaxed follow-through.
        const kick =
          m.kickTime < 0.105
            ? Math.sin(((m.kickTime / 0.105) * Math.PI) / 2)
            : 1 - T.MathUtils.smoothstep(m.kickTime, 0.105, 0.38);
        m.animate(
          pose.phase,
          !reduce && pose.strength > 0,
          reduce ? 0 : kick,
          pose.reverse,
          pose.strength,
        );
        if (game.winner === i && !reduce) {
          if (victoryStart < 0) {
            victoryStart = elapsed;
            comics.spawn("pickup", p.x, ground(p.x, p.z) + 2.5, p.z);
          }
          const age = elapsed - victoryStart;
          const hop = Math.max(0, Math.sin(Math.min(1, age / 0.62) * Math.PI));
          m.body.position.y += hop * 0.7;
          m.body.rotation.z = Math.sin(age * 12) * 0.12;
          m.arms.forEach((arm, j) => {
            arm.rotation.z = (j ? 1 : -1) * (2.5 + Math.sin(age * 14) * 0.18);
          });
        }
        m.shield.position.y = 1.12 * scale;
        m.shield.scale.setScalar(scale);
        m.shield.visible =
          p.shield ||
          p.armor > 0 ||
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
        placeContact(m.contact, p.x, p.z, scale);
        const ringScale = (p.id === hero.id ? 1.04 : 1) * scale;
        m.ring.scale.set(ringScale, ringScale, 1);
        conformRing(m.ring, p.x, p.z, ringScale, ground(p.x, p.z));
        if (p.speed > 0 && p.moving && dt > 0 && Math.random() < 0.16)
          burst(p.x - p.dx, p.z - p.dz, p.color, 1);
        m.shield.rotation.y = reduce ? 0 : elapsed;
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
        const detailed =
          Math.hypot(b.x - hero.x, b.z - hero.z) <
          (m.userData.detailed ? 48 : 44);
        m.userData.detailed = detailed;
        m.children.forEach((child) => {
          if (child instanceof T.InstancedMesh) child.visible = detailed;
          if (child.name === "orange" || child.name === "rim") {
            child.visible = owned && detailed;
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
        if (ballDanger[i]!.visible)
          conformRing(
            ballDanger[i]!.children[0] as T.Mesh,
            b.x,
            b.z,
            1,
            ground(b.x, b.z),
            ballDanger[i]!.rotation.y,
          );
        if (b.holder !== null) {
          const holder = game.players[b.holder];
          const pose = players[holder.id].pose;
          const holderScale = players[holder.id].body.scale.x;
          const rolling = reduce ? 0 : pose.strength;
          const tap = 0.5 - 0.5 * Math.cos(pose.phase * 2);
          const dribbleBob = tap * rolling * 0.038;
          const reach = (0.65 + tap * 0.27 * rolling) * holderScale;
          const dribble = {
            x: holder.x - holder.dz * 0.46 * holderScale + holder.dx * reach,
            z: holder.z + holder.dx * 0.46 * holderScale + holder.dz * reach,
          };
          const radial = Math.hypot(dribble.x, dribble.z);
          const keepInside = Math.min(
            1,
            (game.radius - 0.43) / Math.max(0.001, radial),
          );
          m.position.set(
            dribble.x * keepInside,
            ground(dribble.x * keepInside, dribble.z * keepInside) +
              (b.giant ? 0.55 : BALL_RADIUS) +
              dribbleBob,
            dribble.z * keepInside,
          );
          if (rolling > 0) {
            const rotation = (pose.reverse ? -1 : 1) * dt * rolling * 20;
            m.rotateOnWorldAxis(
              rollAxis.set(holder.dz, 0, -holder.dx),
              rotation,
            );
          }
        } else {
          visual.release = Math.min(1, visual.release + Math.max(0, dt) / 0.13);
          m.position.set(
            b.x,
            ground(b.x, b.z) + (b.giant ? 0.55 : BALL_RADIUS),
            b.z,
          );
          if (visual.release < 1)
            m.position.lerp(visual.from, 1 - visual.release);
        }
        m.scale.setScalar(ballRenderScale(b.giant));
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
      drawHands(game, players, camera, reduce);
      aerial.draw(game, elapsed, reduce);
      preserveVehicleSlots(previousCars, game.cars, cars, carWarnings);
      game.cars.forEach((c, i) => {
        if (!cars[i]) {
          cars[i] = makeVehicle(c.variant, i);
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
          const chevron = new T.Shape();
          chevron.moveTo(-0.42, -0.16);
          chevron.lineTo(0, 0.17);
          chevron.lineTo(0.42, -0.16);
          chevron.lineTo(0.42, -0.32);
          chevron.lineTo(0, 0.01);
          chevron.lineTo(-0.42, -0.32);
          chevron.closePath();
          for (let j = 0; j < 3; j++) {
            const lane = new T.Mesh(
              new T.ShapeGeometry(chevron),
              new T.MeshBasicMaterial({ color: "#ff5436", side: T.DoubleSide }),
            );
            lane.rotation.x = -Math.PI / 2;
            lane.position.set(0, 0.06, -2.6 - j * 1.15);
            lane.name = "lane";
            w.add(lane);
          }
          scene.add(w);
          carWarnings[i] = w;
        }
        if (cars[i]!.userData.variant !== (c.variant ?? "sport")) {
          const old = cars[i]!;
          scene.remove(old);
          old.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              for (const material of Array.isArray(o.material)
                ? o.material
                : [o.material])
                material.dispose();
            }
          });
          cars[i] = makeVehicle(c.variant, i);
          scene.add(cars[i]!);
        }
        const m = cars[i]!;
        m.visible = true;
        m.traverse((o) => {
          if (o instanceof T.Mesh)
            o.castShadow = Math.hypot(c.x - hero.x, c.z - hero.z) < 30;
        });
        // Match the rolling terrain at the front and rear axles.
        const travel = m.userData.onPitch
          ? Math.hypot(c.x - m.position.x, c.z - m.position.z)
          : 0;
        m.userData.onPitch = true;
        const pitch = Math.atan(
          (ground(c.x + c.dx, c.z + c.dz) - ground(c.x - c.dx, c.z - c.dz)) *
            0.5,
        );
        const lean = Math.atan(
          (ground(c.x - c.dz, c.z + c.dx) - ground(c.x + c.dz, c.z - c.dx)) *
            0.5,
        );
        m.position.set(c.x, ground(c.x, c.z), c.z);
        m.rotation.set(pitch, Math.atan2(-c.dx, -c.dz), lean, "YXZ");
        const w = carWarnings[i]!;
        w.position.set(c.x, ground(c.x, c.z), c.z);
        w.rotation.y = m.rotation.y;
        const frozen = game.ice > 0;
        const safe = frozen || c.warning > 0;
        const carColor = frozen ? "#73dcff" : safe ? "#ffc34d" : "#ff3d32";
        const paint = m.userData.paint as T.MeshStandardMaterial;
        paint.emissive.set(frozen ? "#3c8fab" : safe ? "#000000" : "#4b0b04");
        paint.emissiveIntensity = frozen ? 0.35 : 0.18;
        if (travel > 0 && !reduce)
          m.children.forEach((o) => {
            if (o.name === "wheel")
              o.rotation.x -= travel / (o.userData.radius ?? 0.4);
          });
        w.visible = true;
        w.children.forEach((o) => {
          if (o.name === "lane") {
            const x = c.x - c.dx * o.position.z,
              z = c.z - c.dz * o.position.z;
            o.position.y = ground(x, z) - w.position.y + 0.055;
          }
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
        w.scale.setScalar(1);
        if (c.warning <= 0 && dt > 0 && Math.random() < 0.08)
          burst(c.x - c.dx, c.z - c.dz, "#e6f2dd", 2);
      });
      for (let i = game.cars.length; i < cars.length; i++) {
        cars[i]!.visible = false;
        carWarnings[i]!.visible = false;
      }
      // Reuse the actual pickup's visual. When one gift disappears, other
      // gifts keep their paint and orientation. A trap never becomes a gift.
      const present = new Set(game.pickups);
      for (const [item, visual] of pickupSlots) {
        if (present.has(item)) continue;
        visual.visible = false;
        pickupSlots.delete(item);
        (item.kind === "gift" ? gifts : traps).push(visual);
      }
      game.pickups.forEach((p) => {
        const distance = Math.hypot(p.x - hero.x, p.z - hero.z);
        let g = pickupSlots.get(p);
        if (distance > 52) {
          if (g) g.visible = false;
          return;
        }
        if (!g) {
          const spare = (p.kind === "gift" ? gifts : traps).pop();
          g = spare ?? new T.Group();
          pickupSlots.set(p, g);
          g.userData.dropKey = null;
          g.rotation.y = p.kind === "gift" ? Math.atan2(p.x, p.z) : 0;
          if (!spare) {
            scene.add(g);
            if (p.kind === "gift") {
              // Every +2 energy pickup uses the same gold wrapping.
              giftTemplate ??= makeGift();
              g.add(giftTemplate.clone());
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
        }
        g.visible = true;
        g.traverse((o) => {
          if (o instanceof T.Mesh)
            o.castShadow =
              o.name !== "giftShadow" && p.kind === "gift" && distance < 16;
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
        } else g.scale.setScalar(0.76);
        g.position.set(p.x, ground(p.x, p.z) + 0.035, p.z);
        if (p.kind === "gift") {
          const glint = g.getObjectByName("giftGlint") as T.Mesh;
          if (glint)
            glint.scale.setScalar(
              reduce ? 0.7 : 0.65 + Math.sin(elapsed * 2 + g.rotation.y) * 0.3,
            );
        }
      });

      carTarget.visible = false;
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
          for (const car of game.cars) {
            const along = (car.x - you.x) * d.x + (car.z - you.z) * d.z;
            const across = Math.abs(
              (car.x - you.x) * d.z - (car.z - you.z) * d.x,
            );
            if (along > 1.4 && across < 1.45 && along - 0.8 < length) {
              length = along - 0.8;
              carTarget.visible = true;
              carTarget.position.set(car.x, 0, car.z);
              conformRing(carTarget, car.x, car.z);
            }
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
        if (
          e.kind === "power" &&
          e.power &&
          e.player > 0 &&
          e.player < game.players.length
        )
          powerBadgeUntil[e.player] = elapsed + 1.4;
        if (e.kind === "kick") {
          // Offset the arc to the kicking foot, even for a rival facing across the pitch.
          const p = game.players[e.player];
          const x = e.x + p.dx * 0.52 - p.dz * 0.36;
          const z = e.z + p.dz * 0.52 + p.dx * 0.36;
          comics.spawn("kick", x, ground(x, z) + 0.42, z);
        } else if (e.kind === "power") {
          if (e.power !== "laser" && e.power !== "mini")
            burst(e.x, e.z, e.power === "grow" ? gold : "#75efff", 20);
        } else if (e.kind === "pickup" || e.kind === "steal") {
          burst(e.x, e.z, gold, 6);
          comics.spawn("pickup", e.x, ground(e.x, e.z) + 1, e.z);
        } else if (e.kind === "trap") burst(e.x, e.z, "#ff5533", 14);
        else if (e.kind === "wreck") {
          wrecks.spawn(e.x, e.z);
          burst(e.x, e.z, "#ffe5a0", 24, 1);
          burst(e.x, e.z, "#c8eeff", 12, 0.6);
        }
      }
      comics.draw(dt, camera, reduce);
      wrecks.draw(dt, reduce);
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
      if (elapsed - lastShadow >= 1 / (lastScale === 1 ? 24 : 15) || dt === 0) {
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
      const badgeSize =
        (40 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / lastH;
      for (let i = 1; i < powerBadges.length; i++) {
        const badge = powerBadges[i]!;
        const rival = game.players[i];
        badge.visible =
          !!rival?.alive &&
          elapsed < powerBadgeUntil[i]! &&
          Math.hypot(rival.x - hero.x, rival.z - hero.z) < 38;
        if (badge.visible) {
          badge.position.set(
            rival.x,
            ground(rival.x, rival.z) + 2.3 * players[i].body.scale.x + 0.8,
            rival.z,
          );
          badge.scale.set(badgeSize, badgeSize, 1);
        }
      }
      renderer.render(scene, camera);
    },
    dispose() {
      sky.dispose();
      wrecks.dispose();
      resetKnockouts();
      if (environment) {
        world.remove(environment.group);
        environment.dispose();
      }
      const geometries = new Set<T.BufferGeometry>();
      const materials = new Set<T.Material>();
      const skeletons = new Set<T.Skeleton>();
      scene.traverse((o) => {
        if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
        if (o instanceof T.Mesh)
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            if (m !== playerContactMaterial && "map" in m)
              (m as T.MeshStandardMaterial).map?.dispose();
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
      for (const skeleton of skeletons) skeleton.dispose();
      for (const g of geometries)
        if (g !== cubeGeo && g !== circleGeo) g.dispose();
      for (const m of materials) {
        if (m instanceof T.SpriteMaterial) m.map?.dispose();
        if (
          m !== flat &&
          m !== playerContactMaterial &&
          ![...materialCache.values()].includes(m as T.MeshLambertMaterial)
        )
          m.dispose();
      }
      playerContactMaterial.map?.dispose();
      playerContactMaterial.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}

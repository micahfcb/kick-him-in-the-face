import * as T from "three";
import { ATLAS, cell, COUNTDOWN, paintAtlas, type Picture } from "./action-atlas.ts";
import type { Frame } from "./frame.ts";
import { ground } from "../field.ts";
import { swatch } from "./parts.ts";
import { Batch } from "./batch.ts";
import { aboveHead, showDangerSigns, showLooseBallArrow } from "./sight.ts";
import { unlit } from "./toon.ts";

/** Shared drawing tools of all effects, markers and signs. Every view adds its
 * copies while it draws; particles.ts draws last and sends them in one go. So
 * the number of draws stays the same however much happens. */

/** Turn a copy to the viewer, or stretch it along a line, on the GPU.
 * The matrix of such a copy holds plain numbers instead of a transform. */
const FACE_GLSL = /* glsl */ `
  vec3 faceViewer(vec3 p, mat4 m) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 above = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 center = m[3].xyz;
    vec3 toViewer = normalize(cameraPosition - center);
    float s = sin(m[0].z), c = cos(m[0].z);
    vec2 q = p.xy * m[0].xy;
    q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    return center + right * q.x + above * q.y + toViewer * (m[1].x + p.z * m[0].x);
  }
  vec3 alongLine(vec3 p, mat4 m) {
    vec3 side = cross(m[1].xyz, cameraPosition - m[3].xyz);
    return m[3].xyz + m[1].xyz * p.y + side / max(length(side), 0.0001) * p.x * m[0].x;
  }`;
const PLACE = /* glsl */ `
  if (vMode > 1.5 && vMode < 2.5) world = vec4(alongLine(position, instanceMatrix), 1.0);
  else if (vMode > 0.5 && vMode < 1.5) world = vec4(faceViewer(position, instanceMatrix), 1.0);`;

/** Mode, a whole number and an opacity in the one spare number of a copy. */
const code = (mode: number, index: number, opacity: number) =>
  mode * 64 + index + Math.max(0, Math.min(0.996, opacity));
const DECODE = /* glsl */ `
  vMode = floor(instanceValue / 64.0);
  float rest = instanceValue - vMode * 64.0;
  float index = floor(rest);
  vShow = min(1.0, (rest - index) * 1.005);`;

const matrix = new T.Matrix4(),
  spot = new T.Object3D(),
  white = new T.Color(1, 1, 1),
  dangerRed = swatch("#ff3426"),
  impactCream = swatch("#fff5d6");

/** Numbers for faceViewer(). `push` moves the copy toward the viewer. */
function facing(x: number, y: number, z: number, w: number, h: number, spin: number, push: number) {
  const e = matrix.elements;
  e[0] = w;
  e[1] = h;
  e[2] = spin;
  e[4] = push;
  e[12] = x;
  e[13] = y;
  e[14] = z;
  return matrix;
}
function line(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number) {
  const e = matrix.elements;
  e[0] = w;
  e[4] = dx;
  e[5] = dy;
  e[6] = dz;
  e[12] = x;
  e[13] = y;
  e[14] = z;
  return matrix;
}
function lying(x: number, y: number, z: number, w: number, l: number, turn: number) {
  spot.position.set(x, y, z);
  spot.rotation.y = turn;
  spot.scale.set(w, 1, l);
  spot.updateMatrix();
  return spot.matrix;
}

/** Like lying(), but tilted with the slope, for flat light on a hill. */
function onSlope(x: number, y: number, z: number, size: number) {
  const r = Math.min(3, size * 0.4);
  spot.rotation.set(
    Math.atan2(ground(x, z - r) - ground(x, z + r), 2 * r),
    0,
    Math.atan2(ground(x + r, z) - ground(x - r, z), 2 * r),
  );
  lying(x, y, z, size, size, 0);
  spot.rotation.set(0, 0, 0);
  return spot.matrix;
}

/** Pictures from the sheet. */
function cards(parent: T.Object3D, map: T.Texture | null, capacity: number, name: string, over: boolean) {
  const arrow = cell("arrow"), chevron = cell("chevron");
  const material = unlit({
    transparent: true,
    side: T.DoubleSide,
    haze: !over,
    depthTest: !over,
    hooks: {
      uniforms: { atlas: { value: map } },
      vertexHead: `attribute float instanceValue; varying vec2 vCell; varying float vShow; float vMode; ${FACE_GLSL}`,
      vertex: `${DECODE}
        vCell = (vec2(mod(index, ${ATLAS.columns}.0), ${ATLAS.rows - 1}.0 - floor(index / ${ATLAS.columns}.0)) + uv)
          / vec2(${ATLAS.columns}.0, ${ATLAS.rows}.0);
        if (vMode < 0.5) transformed = vec3(position.x, 0.0, -position.y);`,
      place: PLACE,
      surfaceHead: "uniform sampler2D atlas; varying vec2 vCell; varying float vShow;",
      surface: /* glsl */ `
        vec4 paint = texture2D(atlas, vCell);
        if (paint.a < 0.01) discard;
        albedo *= pow(paint.rgb / paint.a, vec3(2.2));
        alpha = paint.a * vShow;`,
    },
  });
  // release() frees textures that it finds on a material.
  Object.assign(material, { atlas: map });
  const batch = new Batch(parent, new T.PlaneGeometry(1, 1), material, capacity, {
    name,
    renderOrder: over ? 9 : 5,
    values: true,
  });
  return {
    batch,
    /** Face the viewer. Width and height in units, `spin` in radians. */
    face(
      picture: number,
      x: number,
      y: number,
      z: number,
      size: number,
      color = white,
      opacity = 1,
      spin = 0,
      push = 0,
      height = size,
    ) {
      // The downward arrow in the world marks the next loose ball.
      if (!over && picture === arrow && spin === Math.PI && !showLooseBallArrow()) return;
      batch.add(facing(x, y, z, size, height, spin, push), color, code(1, picture, opacity));
    },
    /** A picture placed in a world plane, with no billboard or head clearance. */
    oriented(picture: number, transform: T.Matrix4, opacity: number) {
      batch.add(transform, white, code(3, picture, opacity));
    },
    /** Lie on the ground. The top of the picture points along the turn, -z for 0. */
    lie(
      picture: number,
      x: number,
      y: number,
      z: number,
      width: number,
      length: number,
      turn: number,
      color = white,
      opacity = 1,
    ) {
      // Ground lanes stop pointing after the winner is chosen.
      if (picture === chevron && !showDangerSigns()) return;
      batch.add(lying(x, y, z, width, length, turn), color, code(0, picture, opacity));
    },
    /** Stretch along a direction, for sparks and speed lines. */
    along(
      picture: number,
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      dz: number,
      width: number,
      color = white,
      opacity = 1,
    ) {
      batch.add(line(x, y, z, dx, dy, dz, width), color, code(2, picture, opacity));
    },
  };
}

/** Rings, discs and clocks on the turf. Only the ring itself is shaded, also for
 * a wide one, and it follows the hills. */
function hoops(parent: T.Object3D, name: string) {
  const SEGMENTS = 56;
  const points: number[] = [],
    up: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    points.push(i / SEGMENTS, 0, 0, i / SEGMENTS, 1, 0);
    up.push(0, 1, 0, 0, 1, 0);
    if (i < SEGMENTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(up, 3));
  geometry.setIndex(index);
  const material = unlit({
    transparent: true,
    onTurf: true,
    side: T.DoubleSide,
    hooks: {
      vertexHead: "attribute float instanceValue; varying vec4 vHoop;",
      // Hole, share of the circle and opacity in 8 bits each; negative is dashed.
      vertex: /* glsl */ `
        float bits = abs(instanceValue);
        float hole = mod(bits, 256.0);
        float part = mod(floor(bits / 256.0), 256.0);
        float show = floor(bits / 65536.0);
        float angle = position.x * part / 255.0 * 6.2831853;
        vHoop = vec4(position.y, show / 255.0, instanceValue < 0.0 ? position.x * 12.0 : 0.25, hole);
        transformed = vec3(sin(angle), 0.0, -cos(angle)) * mix(hole / 255.0, 1.0, position.y);`,
      surfaceHead: "varying vec4 vHoop;",
      surface: /* glsl */ `
        if (fract(vHoop.z) > 0.62) discard;
        alpha *= vHoop.y;
        if (vHoop.w < 0.5) alpha *= mix(0.45, 1.0, vHoop.x * vHoop.x);
        else {
          float edge = min(vHoop.x, 1.0 - vHoop.x);
          albedo = mix(albedo * 0.22 + vec3(0.0, 0.006, 0.02), albedo, smoothstep(0.1, 0.17, edge));
        }`,
    },
  });
  const batch = new Batch(parent, geometry, material, 48, { name, renderOrder: 2, values: true });
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return {
    batch,
    /** `width` runs inward from the radius; a width of the radius gives a disc.
     * `part` is the share of the circle to show, clockwise from the turn. */
    ring(
      x: number,
      z: number,
      radius: number,
      width: number,
      color: T.Color,
      opacity = 1,
      part = 1,
      turn = 0,
      height = 0.07,
      dashed = false,
    ) {
      if (radius <= 0 || (color.equals(dangerRed) && !showDangerSigns())) return;
      const value = byte(1 - width / radius) + 256 * byte(part) + 65536 * byte(opacity);
      if (value < 65536) return;
      batch.add(lying(x, height, z, radius, radius, turn), color, dashed ? -value : value);
    },
  };
}

const RADIAL = 0,
  COLUMN = 1,
  BEAM = 2,
  THREAD = 3;
/** Additive light: soft discs, columns and beams. Shines into the glow pass. */
function lights(parent: T.Object3D) {
  const material = unlit({
    additive: true,
    covers: 0.7,
    glows: 1,
    side: T.DoubleSide,
    hooks: {
      vertexHead: `attribute float instanceValue; varying vec2 vAt; varying float vShow; varying float vKind; varying float vAbove; float vMode; ${FACE_GLSL}`,
      vertex: `${DECODE}
        vKind = index;
        vAt = uv;
        if (vMode < 0.5) transformed = vec3(position.x, 0.0, -position.y);`,
      // A glow melts into the grass instead of being cut by it.
      place: `${PLACE}
        vAbove = vMode > 0.5 && vMode < 1.5 ? world.y - turfHeight(world.xz) : 9.0;`,
      surfaceHead: "varying vec2 vAt; varying float vShow; varying float vKind; varying float vAbove;",
      surface: /* glsl */ `
        vec2 at = vAt * 2.0 - 1.0;
        float x = 1.0 - at.x * at.x;
        float light, core = 0.0;
        if (vKind < 0.5) {
          light = max(0.0, 1.0 - dot(at, at));
          light *= light;
          core = light * light * 0.5;
        } else if (vKind < 1.5) light = x * x * (1.0 - vAt.y) * (1.0 - vAt.y);
        else {
          light = x * x * 0.8;
          core = vKind < 2.5 ? smoothstep(0.72, 0.84, x) : 0.0;
        }
        albedo = mix(albedo, vec3(1.0), core * 0.85);
        alpha = max(light, core) * vShow * smoothstep(0.0, 1.1, vAbove);`,
    },
  });
  const batch = new Batch(parent, new T.PlaneGeometry(1, 1), material, 32, {
    name: "lights",
    renderOrder: 6,
    values: true,
  });
  return {
    batch,
    /** A soft disc that faces the viewer. */
    glow(x: number, y: number, z: number, size: number, color: T.Color, opacity = 1, push = 0) {
      if (color.equals(dangerRed) && !showDangerSigns()) return;
      batch.add(facing(x, y, z, size, size, 0, push), color, code(1, RADIAL, opacity));
    },
    /** A soft pool of light on the ground. */
    pool(x: number, y: number, z: number, size: number, color: T.Color, opacity = 1) {
      batch.add(onSlope(x, y, z, size), color, code(0, RADIAL, opacity));
    },
    /** A pillar that fades toward its top. */
    column(x: number, y: number, z: number, width: number, height: number, color: T.Color, opacity = 1) {
      batch.add(line(x, y + height / 2, z, 0, height, 0, width), color, code(2, COLUMN, opacity));
    },
    /** With `core` false it only aims and stays in one color. */
    beam(a: T.Vector3, b: T.Vector3, width: number, color: T.Color, opacity = 1, core = true) {
      batch.add(
        line((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, b.x - a.x, b.y - a.y, b.z - a.z, width),
        color,
        code(2, core ? BEAM : THREAD, opacity),
      );
    },
  };
}

/** Comic star with uneven spikes: navy behind, plain color in front. */
function spikeGeometry() {
  const points: number[] = [],
    colors: number[] = [],
    SPIKES = 13;
  const dark = new T.Color("#0e2336");
  const layer = (grow: number, z: number, color: T.Color) => {
    const rim = Array.from({ length: SPIKES * 2 }, (_, i) => {
      const a = (i * Math.PI) / SPIKES + (i % 2 ? 0 : Math.sin(i * 5.3) * 0.07);
      const r = (i % 2 ? 0.58 : 0.84 + 0.16 * Math.sin(i * 2.6)) + grow * (i % 2 ? 0.9 : 1.6);
      return [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5];
    });
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % rim.length]!;
      points.push(0, 0, z, p[0]!, p[1]!, z, q[0]!, q[1]!, z);
      for (let k = 0; k < 3; k++) colors.push(color.r, color.g, color.b);
    });
  };
  layer(0.055, -0.012, dark);
  layer(0, 0, white);
  return flatGeometry(points, colors);
}

function flatGeometry(points: number[], colors: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return g;
}

/** The painted bolt that falls out of the clouds: 1 high, around the middle. */
function boltGeometry() {
  const points: number[] = [],
    colors: number[] = [];
  const xs = [0, 0.34, -0.12, 0.42, -0.3, 0.28, -0.22, 0.5, 0.1];
  const ribbon = (path: number[][], width: number, z: number, color: T.Color) => {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, ay, aw] = path[i]!,
        [bx, by, bw] = path[i + 1]!;
      const a = width * aw!,
        b = width * bw!;
      points.push(ax! - a, ay! - 0.5, z, ax! + a, ay! - 0.5, z, bx! + b, by! - 0.5, z);
      points.push(ax! - a, ay! - 0.5, z, bx! + b, by! - 0.5, z, bx! - b, by! - 0.5, z);
      for (let k = 0; k < 6; k++) colors.push(color.r, color.g, color.b);
    }
  };
  const main = xs.map((x, i) => {
    const t = i / (xs.length - 1);
    return [x * (0.35 + t), t, 0.25 + t * 0.9];
  });
  const branch = (at: number, side: number) => {
    const [x, y, w] = main[at]!;
    return [
      [x!, y!, w! * 0.6],
      [x! + side * 0.9, y! - 0.07, w! * 0.42],
      [x! + side * 0.75, y! - 0.13, w! * 0.32],
      [x! + side * 1.6, y! - 0.2, 0],
    ];
  };
  const paths = [main, branch(4, -1), branch(6, 1), branch(2, 1)];
  for (const [width, z, color] of [
    [0.52, -0.03, "#101a4a"],
    [0.38, -0.02, "#8d6bff"],
    [0.25, -0.01, "#ffe45c"],
    [0.12, 0, "#ffffff"],
  ] as const)
    for (const path of paths) ribbon(path, width, z, new T.Color(color));
  return flatGeometry(points, colors);
}

/** Solid comic shapes that face the viewer. Being solid, they cost no blending. */
function solids(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  name: string,
  capacity: number,
  glows: number,
) {
  const stars = name === "spikes";
  return new Batch(
    parent,
    geometry,
    unlit({
      vertexColors: true,
      side: T.DoubleSide,
      haze: false,
      glows,
      hooks: {
        vertexHead: `attribute float instanceValue; float vMode; ${FACE_GLSL} ${stars ? "varying float vInk;" : ""}`,
        vertex: stars ? "vMode = 1.0; vInk = step(instanceValue, 1.5) + step(-0.006, position.z);" : "vMode = instanceValue;",
        surfaceHead: stars ? "varying float vInk;" : "",
        surface: stars ? "if (vInk < 0.5) discard;" : "",
        // The layers of the bolt keep their order along the view.
        place: stars ? PLACE : `${PLACE}
          world.xyz += normalize(cameraPosition - world.xyz) * position.z * instanceMatrix[0].x;`,
      },
    }),
    capacity,
    { name, values: true },
  );
}

function createKit(root: T.Object3D) {
  const map = paintAtlas();
  const near = cards(root, map, 256, "cards", false),
    over = cards(root, map, 48, "signs", true),
    hoop = hoops(root, "hoops"),
    light = lights(root),
    spikes = solids(root, spikeGeometry(), "spikes", 12, 0.25),
    bolts = solids(root, boltGeometry(), "bolts", 8, 1);
  const all = [near.batch, hoop.batch, light.batch, spikes, bolts];
  const send = (b: Batch) => {
    b.end();
    b.begin();
  };
  let late = false, groundCount = 0;
  const bang = cell("bang"), flake = cell("flake");
  const groundPictures = new Set([bang, ...COUNTDOWN]);
  type GroundSign = {
    picture: number; x: number; y: number; z: number; size: number;
    color: T.Color; opacity: number; spin: number; push: number;
  };
  const groundSigns: GroundSign[] = [];
  const foot = new T.Vector3();

  function groundVisibility({ camera, width, height }: Frame, x: number, z: number) {
    foot.set(x, ground(x, z), z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -foot.z;
    if (depth <= 6) return 0;
    foot.applyMatrix4(camera.projectionMatrix);
    if (foot.z >= 1) return 0;
    const margin = Math.min((1 - Math.abs(foot.x)) * width / 2, (1 - Math.abs(foot.y)) * height / 2);
    return Math.min(T.MathUtils.smoothstep(depth, 6, 10), T.MathUtils.smoothstep(margin, 24, 72));
  }
  return {
    cards: near,
    /** In front of everything and without haze: signs at the edge of the screen. */
    signs: {
      batch: over.batch,
      /** Over a thing on the pitch. It never lies on the player's head or back. */
      face(picture: number, x: number, y: number, z: number, size: number, color = white, opacity = 1, spin = 0, push = 0) {
        const onGround = groundPictures.has(picture);
        if (!showDangerSigns() && (onGround || picture === flake)) return;
        if (late && onGround) {
          const sign = { picture, x, y, z, size, color, opacity, spin, push };
          if (groundCount < groundSigns.length) Object.assign(groundSigns[groundCount]!, sign);
          else groundSigns.push(sign);
          groundCount++;
          return;
        }
        over.face(picture, x, y + aboveHead(x, y, z, size), z, size, color, opacity, spin, push);
      },
      /** Draw the signs whose place on the pitch is in view. A sign that hands
       * over to an edge cue stays readable until then. Any other sign fades out. */
      ground(frame: Frame, handsOver: (x: number, z: number) => boolean) {
        for (let i = 0; i < groundCount; i++) {
          const { picture, x, y, z, size, color, opacity, spin, push } = groundSigns[i]!;
          const visible = groundVisibility(frame, x, z);
          if (!visible) continue;
          const alpha = handsOver(x, z) ? 0.55 + 0.45 * visible : visible;
          over.face(picture, x, y + aboveHead(x, y, z, size), z,
            size * (0.68 + 0.32 * visible), color, opacity * alpha, spin, push);
        }
      },
      /** This place on the pitch is out of view, so its sign is as well. */
      outOfView: (frame: Frame, x: number, z: number) => groundVisibility(frame, x, z) === 0,
      /** At a fixed place on the screen. */
      fixed: over.face,
    },
    hoops: hoop,
    lights: light,
    /** One silhouette with a flat color inset and a rim on the impact frame. */
    spike(x: number, y: number, z: number, size: number, color: T.Color, spin = 0, push = 0, accent?: T.Color, impact = false) {
      if (size <= 0) return;
      if (impact)
        spikes.add(facing(x, y, z, size * 1.15, size * 1.15, spin, push - 0.13), impactCream, 1);
      spikes.add(facing(x, y, z, size, size, spin, push), color, 1);
      if (accent)
        spikes.add(facing(x, y, z, size * 0.69, size * 0.69, spin, push + 0.13), accent, 2);
    },
    bolt(x: number, y: number, z: number, height: number, width: number, color = white) {
      if (width > 0) bolts.add(line(x, y + height / 2, z, 0, height, 0, width), color, 2);
    },
    /** The same bolt from its foot to any other point. */
    boltBetween(foot: T.Vector3, top: T.Vector3, width: number) {
      if (width > 0)
        bolts.add(
          line((foot.x + top.x) / 2, (foot.y + top.y) / 2, (foot.z + top.z) / 2, top.x - foot.x, top.y - foot.y, top.z - foot.z, width),
          white,
          2,
        );
    },
    /** Send this frame's copies and start the next frame empty. */
    flush() {
      all.forEach(send);
      if (!late) send(over.batch);
    },
    /** Another view adds signs after flush() and calls sendSigns() itself. */
    lateSigns() {
      late = true;
    },
    sendSigns() {
      send(over.batch);
      groundCount = 0;
    },
  };
}
export type Kit = ReturnType<typeof createKit>;

const kits = new WeakMap<T.Object3D, Kit>();
/** The one kit of a scene. Any object inside the scene leads to it. */
export function actionKit(inside: T.Object3D): Kit {
  let root = inside;
  while (root.parent) root = root.parent;
  let kit = kits.get(root);
  if (!kit) kits.set(root, (kit = createKit(root)));
  return kit;
}
export { cell };
export type { Picture };

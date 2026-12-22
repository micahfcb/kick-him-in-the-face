import * as T from "three";
import { teams } from "../cities.ts";
import type { Weather } from "../field.ts";
import type { Frame } from "./frame.ts";
import { toon } from "./toon.ts";
import { SLICES, sliceOf } from "./venue-kit.ts";
import { bowlAt, FRONT, TUNNEL } from "./venue-stadium.ts";

const TAU = Math.PI * 2,
  SEAT = 1.62,
  ROW = 1.28,
  /** Closer than this, spectators get round heads and arms with hands. */
  NEAR = 80;

/** One spectator as a flat cut-out. Parts: 0 shirt, 1 skin, 2 hair, 3 scarf. */
function figure(detailed: boolean) {
  const position: number[] = [],
    part: number[] = [];
  const fan = (points: [number, number][], kind: number, arm = 0) => {
    for (let i = 1; i + 1 < points.length; i++)
      for (const p of [points[0]!, points[i]!, points[i + 1]!]) {
        position.push(p[0], p[1], arm);
        part.push(kind);
      }
  };
  if (detailed) {
    fan([[-0.5, 0], [0.5, 0], [0.56, 0.72], [0.34, 1.0], [-0.34, 1.0], [-0.56, 0.72]], 0);
    const head = (from: number, to: number, r: number, lift: number) =>
      Array.from({ length: 6 }, (_, i): [number, number] => {
        const a = from + ((to - from) * i) / 5;
        return [Math.sin(a) * r, 1.36 + lift + Math.cos(a) * r];
      });
    fan(head(-2.7, 2.7, 0.33, 0), 1);
    fan(head(-1.25, 1.25, 0.37, 0.03), 2);
    // A scarf in the other club color; joy lifts it over the head.
    fan([[-0.36, 0.86], [0.36, 0.86], [0.36, 1.06], [-0.36, 1.06]], 3, 2);
    // Arms turn around the shoulder: 1 on the arm, with its side in x.
    for (const s of [-1, 1]) {
      fan([[s * 0.4, 0.95], [s * 0.62, 0.9], [s * 0.66, 0.2], [s * 0.5, 0.2]], 0, 1);
      fan([[s * 0.48, 0.24], [s * 0.7, 0.24], [s * 0.6, -0.02]], 1, 1);
    }
  } else {
    fan([[-0.55, 0], [0.55, 0], [0.42, 1.0], [-0.42, 1.0]], 0);
    fan([[-0.24, 1.0], [0.24, 1.0], [0.34, 1.42], [-0.34, 1.42]], 1);
    fan([[-0.38, 1.4], [0.38, 1.4], [0, 1.78]], 2);
    for (const s of [-1, 1]) fan([[s * 0.4, 0.95], [s * 0.68, 0.85], [s * 0.6, 0.05]], 0, 1);
  }
  return {
    position: new T.Float32BufferAttribute(position, 3),
    part: new T.Float32BufferAttribute(part, 1),
  };
}

/** Pictures that fans form in the stands: ball, star and heart. */
const motifs: ((x: number, y: number) => boolean)[] = [
  (x, y) => { const r = Math.hypot(x, y); return r < 1 && (r > 0.78 || r < 0.36); },
  (x, y) => { const a = Math.atan2(x, y); return Math.hypot(x, y) < 0.68 + 0.32 * Math.cos(a * 5); },
  (x, y) => { const u = Math.abs(x) * 1.15, v = y * 1.1 + 0.25; return u * u + (v - 0.62 * Math.sqrt(u)) ** 2 < 0.62; },
];

const SKINS = ["#ffd9b8", "#ecb183", "#c08154", "#8a5836"],
  HAIRS = ["#3a2f40", "#6f4a30", "#c08c4c", "#2b2d38"];

/** The seats of a city's bowl with who sits there. The order is mixed, so any
 * share of it fills the stands evenly. */
export function seats(city: number, kits: { main: string; second: string }) {
  let seed = city * 977 + 5;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const color = (hex: string) => new T.Color(hex);
  const main = color(kits.main), second = color(kits.second);
  const calm = ["#f4ead6", "#41526e", "#8a97ab", "#c9b59a", "#5d6f63"].map(color);
  const people: { x: number; y: number; z: number; seed: number; shirt: T.Color; skin: number; fan: number }[] = [];
  const shirt = new T.Color();
  const tier = (rows: number, at: (row: number, angle: number) => [number, number], upper: boolean) => {
    for (let row = 0; row < rows; row++) {
      const count = Math.floor((TAU * (FRONT + 8 + row * ROW + (upper ? 16 : 0))) / SEAT);
      for (let i = 0; i < count; i++) {
        const angle = ((i + (row % 2) * 0.5) / count) * TAU;
        const place = at(row, angle);
        // Aisles, tunnel and a few empty seats.
        const aisle = Math.abs(((angle / TAU) * 32) % 1 - 0.5) * (TAU / 32) * place[0] < 0.95;
        const away = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
        if (place[1] < 0 || aisle || rand() < 0.07 || (!upper && row < 4 && away < TUNNEL * 1.15)) continue;
        // Blocks of 1/16 turn. Three of them belong to the player's fans.
        const block = Math.floor((angle / TAU) * 32 + 0.5) % 32;
        const ours = block === 2 || block === 30 || block === 9 || block === 23 || block === 16;
        const pick = rand();
        // 1 and 2 wear the player's two colors, which the shader fills in.
        const fan = ours ? (pick < 0.7 ? 1 : pick < 0.86 ? 2 : 0) : 0;
        if (ours) shirt.copy(calm[0]!);
        else {
          const lead = Math.floor(block / 2) % 2 ? main : second, other = lead === main ? second : main;
          // Whole blocks lean to light or to dark, so that they still tell apart
          // when low sun takes the colors away.
          const quiet = Math.floor(block / 2) % 2 ? [calm[0]!, calm[3]!] : [calm[1]!, calm[4]!];
          shirt.copy(pick < 0.62 ? lead : pick < 0.68 ? other : quiet[Math.floor(rand() * 2)]!)
            .multiplyScalar(Math.floor(block / 2) % 2 ? 1.25 : 0.52);
        }
        // Card pictures in the middle of the long sides.
        if (upper)
          for (const [k, center] of [Math.PI / 2, -Math.PI / 2].entries()) {
            const u = (Math.atan2(Math.sin(angle - center), Math.cos(angle - center)) * place[0]) / 9.5,
              v = (row - 5) / 5;
            if (Math.abs(u) < 1.35)
              shirt.copy(motifs[(city + k) % motifs.length]!(u, v) ? calm[0]! : k ? main : second);
          }
        shirt.offsetHSL(0, 0, (rand() - 0.5) * 0.07);
        people.push({ x: Math.sin(angle) * place[0], y: place[1], z: -Math.cos(angle) * place[0], seed: rand(), shirt: shirt.clone(), skin: Math.floor(rand() * 16), fan });
      }
    }
  };
  tier(12, (row, angle) => {
    const b = bowlAt(angle, city), r = b.r0 + 0.7 + row * ROW;
    return [r, r > b.r1 - 0.3 ? -1 : b.y0 + (row * ROW + 0.5) * 0.56];
  }, false);
  tier(11, (row, angle) => {
    const b = bowlAt(angle, city), r = b.r1 + 1.3 + row * ROW;
    return [r, b.upper < 0.2 || r > b.r2 - 0.3 ? -1 : b.y2 + (row * ROW + 0.5) * (10 / 14)];
  }, true);
  for (let i = people.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [people[i], people[k]] = [people[k]!, people[i]!];
  }
  return people;
}

/** Thousands of painted spectators in a few draws. They nod along, jump after
 * a knockout and run a wave around the stands after a win. */
export function crowdView(scene: T.Object3D) {
  const shapes = [figure(true), figure(false)];
  /** Excitement, wave angle, wave strength, share of idle motion. */
  const uCheer = { value: new T.Vector4(0, 0, 0, 1) };
  const uFlash = { value: 0 };
  const fans = [new T.Color("#ff681f"), new T.Color("#132849")],
    kit = [new T.Color(), new T.Color()];
  const material = toon({
    gloss: 0,
    rim: 0.25,
    weathered: 0.5,
    side: T.DoubleSide,
    hooks: {
      uniforms: {
        uCheer,
        uFlash,
        uFans: { value: fans },
        uKit: { value: kit },
        uSkins: { value: [...SKINS, ...HAIRS].map((c) => new T.Color(c)) },
      },
      vertexHead: /* glsl */ `
        attribute float part;
        attribute vec4 seat;
        attribute vec4 shirt;
        uniform vec4 uCheer;
        uniform vec3 uSkins[8], uFans[2], uKit[2];
        varying vec4 vCoat;`,
      place: /* glsl */ `
        float mood = fract(seat.w * 7.13), beat = uTime * (6.5 + 2.5 * mood) + seat.w * 40.0;
        float turn = atan(seat.x, -seat.z);
        float wave = pow(max(0.0, cos(turn - uCheer.y)), 14.0) * uCheer.z;
        // Most fans jump at a knockout, some only raise their arms.
        float joy = clamp(max(uCheer.x * 1.5 - mood * 0.7, wave), 0.0, 1.0);
        float nod = 0.07 * sin(uTime * (1.6 + mood) + seat.w * 50.0) * uCheer.w;
        float hop = abs(sin(beat)) * joy * uCheer.w * 0.8 + wave * 0.5 + nod;
        vec2 body = position.xy;
        if (position.z > 1.5) {
          body.y += joy * 1.05;
          body.x *= 1.0 + joy;
          body *= step(mood, 0.38);
        } else if (position.z > 0.5) {
          float a = sign(body.x) * (joy * (2.3 + 0.35 * sin(beat * 2.0) * uCheer.w) + 0.12) * min(1.0, joy + 0.2);
          vec2 joint = vec2(sign(body.x) * 0.46, 0.9), d = body - joint;
          body = joint + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
        }
        body.x += body.y * 0.06 * sin(uTime * (1.1 + mood * 0.8) + seat.w * 30.0) * uCheer.w;
        vec3 toEye = vec3(cameraPosition.x - seat.x, 0.0, cameraPosition.z - seat.z);
        toEye /= max(length(toEye), 0.01);
        float big = 1.02 + 0.2 * mood;
        world.xyz = seat.xyz + vec3(toEye.z, 0.0, -toEye.x) * body.x * big;
        world.y += body.y * big + max(0.0, hop);
        objectNormal = normalize(toEye + vec3(toEye.z, 0.0, -toEye.x) * body.x * 0.9 + vec3(0.0, 0.5, 0.0));
        float who = floor(shirt.w * 255.0 + 0.5);
        float fan = floor(who / 16.0);
        who = mod(who, 16.0);
        vec3 cloth = fan < 0.5 ? shirt.rgb * shirt.rgb : uFans[int(fan) - 1] * (0.8 + 0.35 * mood);
        vCoat.rgb = part < 0.5 ? cloth
          : part < 1.5 ? uSkins[int(mod(who, 4.0))] : part < 2.5 ? uSkins[4 + int(floor(who / 4.0))]
          : fan > 0.5 ? uFans[1] : uKit[int(step(0.5, mood * 2.6))];
        // Rows behind stand in the shade of the rows in front.
        vCoat.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.9, position.y);
        // The wave shows from afar as a bright band that runs around.
        vCoat.rgb *= 1.0 + 0.45 * wave;
        vCoat.w = step(0.9985, fract(seat.w * 91.7 + floor(uTime * 7.0 + seat.w * 9.0) * 0.137));`,
      surfaceHead: "varying vec4 vCoat; uniform float uFlash;",
      surface: "albedo = mix(vCoat.rgb, vec3(dot(vCoat.rgb, vec3(0.3, 0.5, 0.2))) * 0.8 + 0.05, 0.15); glow += vec3(1.0, 0.98, 0.9) * vCoat.w * uFlash;",
    },
  });
  type Slice = { meshes: T.Mesh<T.InstancedBufferGeometry>[]; total: number; middle: T.Vector3 };
  let slices: Slice[] = [];
  let joy = 0,
    waving = 0,
    team = -1;
  const clear = () => {
    for (const { meshes } of slices)
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    slices = [];
  };
  return {
    fill(city: number, kits: Parameters<typeof seats>[1], weather: Weather = "clear") {
      // The stands take only a share of the haze.
      material.toon.uHaze.value = weather === "sunset" ? 0.42 : 0.75;
      clear();
      joy = waving = 0;
      kit[0]!.set(kits.main);
      kit[1]!.set(kits.second);
      const parts = Array.from({ length: SLICES }, () => [] as ReturnType<typeof seats>);
      for (const p of seats(city, kits)) parts[sliceOf(p.x, p.z)]!.push(p);
      slices = parts.map((people, i) => {
        const seat = new Float32Array(people.length * 4),
          shirt = new Uint8Array(people.length * 4);
        const middle = new T.Vector3();
        people.forEach((p, k) => {
          seat.set([p.x, p.y, p.z, p.seed], k * 4);
          shirt.set([...[p.shirt.r, p.shirt.g, p.shirt.b].map((v) => Math.sqrt(v) * 255), p.skin + p.fan * 16], k * 4);
          middle.add(new T.Vector3(p.x, p.y, p.z).divideScalar(people.length));
        });
        const at = new T.InstancedBufferAttribute(seat, 4),
          coat = new T.InstancedBufferAttribute(shirt, 4, true);
        const meshes = shapes.map((shape, k) => {
          const g = new T.InstancedBufferGeometry();
          g.setAttribute("position", shape.position);
          g.setAttribute("part", shape.part);
          g.setAttribute("seat", at);
          g.setAttribute("shirt", coat);
          g.instanceCount = people.length;
          g.boundingSphere = new T.Sphere(middle, 75);
          const mesh = new T.Mesh(g, material);
          mesh.name = `Crowd ${i} ${k ? "far" : "near"}`;
          mesh.visible = k === 1;
          mesh.matrixAutoUpdate = false;
          scene.add(mesh);
          return mesh;
        });
        return { meshes, total: people.length, middle };
      });
    },
    draw({ game, dt, reduce, detail, camera }: Frame) {
      const { team: home } = game.players[0]!;
      if (home !== team) {
        team = home;
        fans[0]!.set(teams[home]!.color);
        fans[1]!.set(teams[home]!.accent);
      }
      for (const event of game.events) {
        if (event.kind === "out") joy = event.source === 0 ? 1.25 : Math.max(joy, 0.95);
        else if (event.kind === "wreck") joy = Math.max(joy, 0.8);
      }
      const step = Math.max(0, Math.min(dt, 0.1)), won = game.winner !== null;
      joy = won ? Math.max(joy, 0.75) : Math.max(0, joy - step * 0.42);
      waving += ((won ? 1 : 0) - waving) * Math.min(1, step * 1.5);
      const moves = !reduce && detail.lively;
      const u = uCheer.value;
      // Raised arms stay with reduced motion; hops, waves and flashes do not.
      u.x = reduce ? Math.min(joy, 0.5) : joy;
      if (moves) u.y = (u.y + step * 1.9) % TAU;
      // A gentle wave runs at all times and grows after a win.
      // Motion fades in and out with the quality step.
      const ease = reduce ? 1 : Math.min(1, step * 1.5);
      u.z += ((moves ? Math.max(0.45, waving) : 0) - u.z) * ease;
      u.w += ((moves ? 1 : 0) - u.w) * ease;
      uFlash.value = moves ? Math.min(1, joy) * 0.9 : 0;
      const share = 0.45 + 0.55 * detail.density;
      for (const { meshes, total, middle } of slices) {
        const near = detail.tier > 0 &&
          Math.hypot(middle.x - camera.position.x, middle.z - camera.position.z) < NEAR;
        meshes.forEach((mesh, k) => {
          mesh.visible = near === (k === 0);
          mesh.geometry.instanceCount = Math.round(total * share);
        });
      }
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}

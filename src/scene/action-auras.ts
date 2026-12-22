import * as T from "three";
import { ground } from "../field.ts";
import { playerScale, type Ball, type Player } from "../game.ts";
import { actionKit, cell } from "./action-kit.ts";
import { BESIDE, POWER_COLOR } from "./action-powers.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import { swatch, white } from "./parts.ts";
import { inTheWay, right } from "./sight.ts";
import { unlit } from "./toon.ts";

const SHIELD = 0,
  ARMOR = 1,
  GHOST = 2,
  /** Added for the player we follow: a gold rim, like the gold ring on the turf. */
  OWN = 3;

/** Bubble, honeycomb and mist around a player, all in one draw. */
function bubbleMaterial() {
  return unlit({
    transparent: true,
    hooks: {
      vertexHead: "attribute float instanceValue; varying vec3 vOut; varying vec3 vToEye; varying float vStyle;",
      vertex: "vOut = position; vStyle = instanceValue;",
      place: "vToEye = cameraPosition - world.xyz;",
      surfaceHead: /* glsl */ `
        uniform float uTime;
        varying vec3 vOut; varying vec3 vToEye; varying float vStyle;
        float comb(vec2 p) {
          vec2 s = vec2(1.0, 1.7320508);
          vec2 a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5;
          vec2 g = dot(a, a) < dot(b, b) ? a : b;
          g = abs(g);
          return 0.5 - max(g.x, dot(g, s * 0.5));
        }`,
      surface: /* glsl */ `
        vec3 n = normalize(vOut);
        float style = floor(vStyle), show = (vStyle - style) * 1.02;
        float own = step(2.5, style);
        style -= own * 3.0;
        float rim = 1.0 - abs(dot(n, normalize(vToEye)));
        float line = smoothstep(0.52, 0.58, rim), ink = smoothstep(0.7, 0.75, rim);
        if (style < 0.5) {
          // Soap bubble: a crisp edge and two painted highlights. They stay at the
          // upper left edge of the picture, so they never cover the player.
          vec3 eye = normalize(vToEye), right = normalize(vec3(eye.z, 0.0, -eye.x)), up = cross(eye, right);
          float shine = smoothstep(0.965, 0.975, dot(n, normalize(eye * 0.55 - right * 0.62 + up * 0.56)))
            + smoothstep(0.991, 0.995, dot(n, normalize(eye * 0.55 - right * 0.3 + up * 0.78)));
          alpha = 0.12 + rim * rim * 0.4 + line * 0.5;
          albedo = mix(albedo, vec3(1.0), max(line * 0.6, min(shine, 1.0) * own));
          alpha = max(alpha, min(shine, 1.0) * 0.9 * own);
        } else if (style < 1.5) {
          float cells = comb(vec2(atan(n.x, n.z) * 2.55, n.y * 3.4 + uTime * 0.25));
          float wire = 1.0 - smoothstep(0.05, 0.1, cells);
          float shade = smoothstep(0.17, 0.13, cells) * (1.0 - wire);
          alpha = 0.16 + wire * 0.65 + line * 0.3;
          albedo = mix(albedo, vec3(1.0), wire * 0.7 + line * 0.3);
          albedo = mix(albedo, vec3(0.06, 0.03, 0.3), shade * 0.85);
          alpha = max(alpha, shade * 0.6);
        } else {
          // Mist that rises and thins out at the top.
          float wave = sin(atan(n.x, n.z) * 5.0 + uTime * 1.6) * 0.12;
          alpha = rim * 0.75 * smoothstep(0.95, 0.1, n.y + wave);
          albedo = mix(albedo, vec3(1.0), line * 0.4);
        }
        float gold = smoothstep(0.55, 0.59, rim) * own * step(style, 1.5);
        albedo = mix(albedo, vec3(1.0, 0.62, 0.06), gold);
        alpha = max(alpha, gold * 0.95);
        // A painted edge, so that it also reads on snow.
        ink *= style < 1.5 ? 0.85 : 0.4;
        albedo = mix(albedo, vec3(0.01, 0.07, 0.22), ink);
        alpha = max(alpha, ink);
        alpha = min(alpha, 0.95) * show;`,
    },
  });
}

/** What stays on a player while a power runs. */
export function aurasView(scene: T.Scene, particles: Particles) {
  const kit = actionKit(scene),
    { fx, puffs } = particles;
  const bubbles = new Batch(scene, new T.SphereGeometry(1.4, 24, 16), bubbleMaterial(), 16, {
    name: "bubble",
    renderOrder: 4,
    values: true,
  });
  const spot = new T.Object3D();
  const had = new Uint8Array(16),
    steps = new Float64Array(16);
  const swirl = cell("swirl"),
    star = cell("star"),
    streak = cell("streak"),
    bolt = cell("bolt"),
    magnet = cell("power-magnet"),
    clock = cell("power-slow"),
    triple = cell("ball"),
    back = cell("power-boomerang"),
    chevron = cell("chevron");

  function bubble(p: Player, y: number, size: number, style: number, color: string, left: number, { elapsed, reduce, hero }: Frame) {
    // The last second and a half blinks slowly, so that nobody is surprised.
    const show = left < 1.5 && !reduce ? 0.5 + 0.45 * Math.sin(elapsed * 10) : 0.95;
    // A rival's shield around or before the player would look like their own.
    const own = p.id === hero.id,
      thin = own ? 0 : inTheWay(p.x, y - 0.25 * size, p.z, 1.4 * size, 2.8 * size, 1.4 * size);
    const breath = reduce ? 1 : 1 + Math.sin(elapsed * 3) * 0.02;
    spot.position.set(p.x, y + 1.15 * size, p.z);
    spot.rotation.set(0, 0, 0);
    spot.scale.setScalar(size * breath);
    spot.updateMatrix();
    bubbles.add(spot.matrix, swatch(color), style + (own ? OWN : 0) + Math.max(0.02, show * (1 - 0.65 * thin)));
  }

  /** The picture of a power that lasts, where its large picture was. */
  const beside = (picture: number, p: Player, y: number) =>
    kit.cards.face(picture, p.x + right.x * BESIDE.side, y + BESIDE.y, p.z + right.z * BESIDE.side, 1.05);

  function aura(p: Player, frame: Frame) {
    const { elapsed, reduce, dt, game } = frame;
    const y = ground(p.x, p.z),
      size = playerScale(p),
      own = p.id === frame.hero.id;
    if (p.shield) bubble(p, y, size, SHIELD, POWER_COLOR.shield, 9, frame);
    if (p.armor > 0) bubble(p, y, size * 1.08, ARMOR, POWER_COLOR.armor, p.armor, frame);
    if (p.ghost > 0) {
      bubble(p, y, size * 1.02, GHOST, POWER_COLOR.ghost, p.ghost, frame);
      if (dt > 0 && p.moving && Math.random() < dt * 7) puffs(p.x - p.dx, p.z - p.dz, POWER_COLOR.ghost, 1, 0.8, 0.6);
    }
    if (p.freeze > 0) {
      // Dizzy: three spirals circle over the head.
      const violet = swatch(POWER_COLOR.pulse);
      kit.hoops.ring(p.x, p.z, 1.3 * size, 0.26, violet, 1, Math.min(1, p.freeze / 4));
      for (let j = 0; j < 3; j++) {
        const a = (j * Math.PI * 2) / 3 + (reduce ? 0 : elapsed * 3.4);
        kit.cards.face(j % 2 ? star : swirl, p.x + Math.cos(a) * 0.72, y + 2.62 * size, p.z + Math.sin(a) * 0.72, 0.62, violet, 1, reduce ? 0 : -elapsed * 5);
      }
    }
    if (p.speed > 0) {
      const orange = swatch(POWER_COLOR.speed);
      if (p.moving && !reduce)
        for (let j = 0; j < 5; j++) {
          const side = (j - 2) * 0.32,
            flow = (elapsed * 3 + j * 0.37) % 1,
            at = 0.7 + flow * 2.4;
          kit.cards.along(
            streak,
            p.x - p.dx * at - p.dz * side,
            y + 0.45 + ((j * 0.43) % 1) * 1.2,
            p.z - p.dz * at + p.dx * side,
            p.dx * 1.7, 0, p.dz * 1.7,
            0.2, j % 2 ? swatch(white) : orange, 0.9 * (1 - flow),
          );
        }
      const turn = Math.atan2(-p.dx, -p.dz);
      for (let j = 0; j < 2; j++) {
        const at = 1.5 + j * 0.85;
        kit.cards.lie(chevron, p.x - p.dx * at, y + 0.07, p.z - p.dz * at, 1.15 - j * 0.2, 0.8, turn, orange, 0.9 - j * 0.3);
      }
      steps[p.id] = steps[p.id]! + dt;
      if (steps[p.id]! > 0.16 && p.moving && dt > 0) {
        steps[p.id] = 0;
        puffs(p.x - p.dx, p.z - p.dz, "#fff0d0", 1, 0.6, 1);
      }
    }
    if (p.magnet > 0) {
      const pink = swatch(POWER_COLOR.magnet),
        pull = reduce ? 0.5 : (elapsed * 0.9) % 1;
      for (let j = 0; j < 2; j++) {
        const t = (pull + j * 0.5) % 1;
        kit.hoops.ring(p.x, p.z, 1.2 + (1 - t) * 5, 0.24, pink, t * 0.9, 1, elapsed, 0.07, true);
      }
      beside(magnet, p, y + Math.sin(elapsed * 4) * (reduce ? 0 : 0.08));
    }
    if (p.grow > 0) {
      const gold = swatch(POWER_COLOR.grow);
      kit.hoops.ring(p.x, p.z, 1.75, 0.3, gold, 1, Math.min(1, p.grow / 8));
    }
    if (p.shrink > 0) kit.hoops.ring(p.x, p.z, 1.1, 0.22, swatch(POWER_COLOR.shrink), 1, Math.min(1, p.shrink / 8));
    if (own && game.slow > 0) {
      // Time runs thick: a clock on the ground and slow, wide rings.
      const pale = swatch(POWER_COLOR.slow),
        t = reduce ? 0.6 : (elapsed * 0.32) % 1;
      kit.hoops.ring(p.x, p.z, 2.5, 0.34, pale, 1, game.slow / 7);
      kit.hoops.ring(p.x, p.z, 2.6 + t * 9, 0.4, pale, (1 - t) * 0.7);
      beside(clock, p, y);
    }
    if (p.armed) armed(p, y, elapsed, reduce);
  }

  /** The next kick is special: its picture circles around the ball. */
  function armed(p: Player, y: number, elapsed: number, reduce: boolean) {
    const x = p.x + p.dx * 0.8,
      z = p.z + p.dz * 0.8,
      turn = reduce ? 0 : elapsed * 3.2;
    const color = swatch(POWER_COLOR[p.armed!]);
    kit.hoops.ring(x, z, 0.95, 0.2, color, 1, 1, turn, 0.08, true);
    if (p.armed === "boomerang") {
      kit.cards.face(back, x + Math.cos(turn) * 0.9, y + 0.8, z + Math.sin(turn) * 0.9, 0.85, undefined, 1, turn);
      return;
    }
    const thunder = p.armed === "thunder";
    if (thunder) kit.lights.glow(x, y + 0.5, z, 2.4, swatch("#8a5cff"), 0.5);
    for (let j = 0; j < 3; j++) {
      const a = turn + (j * Math.PI * 2) / 3;
      kit.cards.face(thunder ? bolt : triple, x + Math.cos(a) * 0.95, y + 0.6 + Math.sin(a * 2) * 0.15, z + Math.sin(a) * 0.95, thunder ? 0.7 : 0.48, thunder ? color : undefined, 1, thunder ? Math.sin(a * 3) * 0.5 : 0);
    }
  }

  /** The Thunderball: a small storm that rolls and leaves dark clouds. */
  function storm(b: Ball, { elapsed, reduce, dt }: Frame) {
    const y = ground(b.x, b.z) + 0.6,
      speed = Math.hypot(b.vx, b.vz) || 1,
      dx = b.vx / speed,
      dz = b.vz / speed;
    const yellow = swatch("#ffe14a"),
      violet = swatch("#7a4dff");
    kit.lights.glow(b.x, y + 0.2, b.z, 3.8, violet, 0.4, -0.4);
    kit.lights.pool(b.x, y - 0.45, b.z, 6, violet, 0.5);
    kit.hoops.ring(b.x, b.z, 1.25, 0.26, yellow, 1, 1, elapsed * 6, 0.08, true);
    // Short bolts circle and breathe. They never blink.
    const beat = reduce ? 0 : elapsed;
    for (let j = 0; j < 4; j++) {
      const a = j * 1.57 + beat * 5,
        r = 1.15 + 0.22 * Math.sin(beat * 9 + j * 2);
      kit.cards.face(bolt, b.x + Math.cos(a) * r, y + 0.35 + Math.abs(Math.sin(a * 2)) * 0.9, b.z + Math.sin(a) * r, 1.05, j % 2 ? yellow : swatch("#e3d6ff"), 1, a);
    }
    for (let j = 0; j < 3; j++) {
      const side = (j - 1) * 0.45;
      kit.cards.along(streak, b.x - dx * 2.2 - dz * side, y + j * 0.15, b.z - dz * 2.2 + dx * side, dx * 3.8, 0, dz * 3.8, 0.7 - Math.abs(side) * 0.6, j === 1 ? yellow : violet, 0.85);
    }
    if (dt > 0 && Math.random() < dt * 22) puffs(b.x - dx * 1.3, b.z - dz * 1.3, Math.random() < 0.5 ? "#4b3d80" : "#7a68b8", 1, 0.62, 1.6, 0.5);
  }

  return {
    reset() {
      had.fill(0);
    },
    draw(frame: Frame) {
      const { game, hero, show } = frame;
      bubbles.begin();
      if (!show && game.winner === null) {
        for (const p of game.players) {
          const guarded = p.shield || p.armor > 0;
          const near = Math.hypot(p.x - hero.x, p.z - hero.z) < 46;
          // A shield that is gone while its owner still stands has burst.
          if (had[p.id] && !guarded && p.alive && near) {
            const y = ground(p.x, p.z) + 1.2;
            fx.wave(p.x, p.z, POWER_COLOR.shield, 1.2, 4, { time: 0.4, width: 0.6 });
            fx.spike(p.x, y, p.z, 3.4, "#bfe4ff", { time: 0.3, push: -0.6 });
            fx.flecks(star, p.x, y, p.z, "#d9f1ff", 8, { size: 0.4, speed: 6, up: 5 });
          }
          had[p.id] = guarded && p.alive ? 1 : 0;
          if (p.alive && near) aura(p, frame);
        }
        for (const b of game.balls) if (b.giant && b.hot) storm(b, frame);
      }
      bubbles.end();
    },
  };
}

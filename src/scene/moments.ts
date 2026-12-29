import type * as T from "three";
import { teams } from "../cities.ts";
import { comicEffects } from "../effects.ts";
import { ground } from "../field.ts";
import { playerScale, type GameEvent } from "../game.ts";
import { wreckVisuals } from "../wreck.ts";
import { aurasView } from "./action-auras.ts";
import { cell } from "./action-kit.ts";
import { powerMoments } from "./action-powers.ts";
import type { beaconsView } from "./beacons.ts";
import { findEdge, newSpot } from "./edge.ts";
import type { Frame } from "./frame.ts";
import { lightUniforms } from "./light.ts";
import type { Particles } from "./particles.ts";
import { swatch } from "./parts.ts";
import { LOOSE_BALL_DELAY, right } from "./sight.ts";

/** Only the first of several quick hits gets the great star. */
const CHAIN = 1.2;
const REWARD_DELAY = 0.63;
const GOLD = "#ffd34d";

function luminance(hex: string) {
  const { r, g, b } = swatch(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The torso and the navy shorts both cross the star during a cartwheel. */
function starAccent(color: string, teamAccent: string) {
  const shirt = luminance(color) + 0.05, shorts = luminance("#14233d") + 0.05;
  const ratio = (a: number, b: number) => Math.max(a, b) / Math.min(a, b);
  const contrast = (hex: string) => {
    const ink = luminance(hex) + 0.05;
    return Math.min(ratio(shirt, ink), ratio(shorts, ink));
  };
  return [teamAccent, "#fff5d6", "#101c32"].reduce((a, b) => contrast(b) > contrast(a) ? b : a);
}

/** Turns simulation events into effects. This is the place for a new visual
 * moment: start it in play() from the pictures, waves and lights of the shared
 * timeline (`particles.fx`). Nothing here needs its own draw. */
export function momentsView(
  scene: T.Scene,
  _fx: T.Object3D,
  particles: Particles,
  beacons: ReturnType<typeof beaconsView>,
) {
  const comics = comicEffects(particles),
    wrecks = wreckVisuals(particles),
    powers = powerMoments(particles),
    auras = aurasView(scene, particles);
  const { fx, puffs } = particles;
  const star = cell("star"),
    streak = cell("streak"),
    blade = cell("blade"),
    paper = cell("paper"),
    bolt = cell("bolt");
  const strikeSpot = newSpot();
  const strikeJerseys: { x: number; z: number; color: string; at: number }[] = [];
  let lastHit = -9,
    storm = 0;

  /** A single team-colored star behind the tumble. The grass takes the
   * contact, while small blades start outside the body and stay low. */
  function bigHit(e: GameEvent, { game, hero, elapsed, reduce }: Frame, featured: boolean, lightning: boolean) {
    const p = game.players[e.player]!,
      { x, z } = e,
      base = ground(x, z),
      size = playerScale(p);
    const great = featured && elapsed - lastHit >= CHAIN;
    if (great) {
      lastHit = elapsed;
      fx.spike(x, base + 1.75 * size, z, 5.8 * Math.max(0.85, size), p.color, {
        time: 0.5,
        push: -2.4 * Math.max(1, size),
        startScale: 0.84,
        steady: reduce,
        accent: starAccent(p.color, teams[p.team]?.accent ?? "#ffffff"),
        impact: 0.048,
        spin: 0.18,
      });
    }
    if (hero.id === 0 && hero.alive) {
      // Start on the child's side of the rival, clear of the cartwheel.
      const side = (hero.x - x) * right.x + (hero.z - z) * right.z < 0 ? -1 : 1;
      const reach = (great ? 3.6 : 3.1) * size * side;
      const besideX = x + right.x * reach, besideZ = z + right.z * reach;
      const y = ground(besideX, besideZ) + 2.1 * size;
      if (!reduce) fx.comets(besideX, y - 0.5 * size, besideZ, 0, GOLD, great ? 5 : 2, star, streak, great ? 0.58 : 0.43, REWARD_DELAY);
      fx.icon(bolt, besideX, y, besideZ, great ? 1.35 : 0.9, {
        time: 0.53, vy: 0.55, delay: REWARD_DELAY,
      });
    }
    if (reduce) return;
    if (!lightning) fx.wave(x, z, p.color, 1.65 * size, (great ? 5.8 : 3.8) * size, {
      time: 0.45, width: 0.48, opacity: 0.75,
    });
    if (great && !lightning)
      fx.flecks(blade, x, base + 0.06, z, "#9abe61", 6, {
        from: 2.2 * size, size: 0.24, width: -1, speed: 2.9, up: 1.65, fall: 8, time: 0.5,
      });
    // The paper and gold start to either side, beyond the arms and boots.
    fx.flecks(paper, x, base + 0.4 * size, z, p.color, great ? 5 : 2, {
      sides: true, from: 3.6 * size, size: 0.29 * size, width: -1,
      speed: 2.2, up: 4.9, fall: 7, time: 0.68, delay: 0.14,
    });
    if (!lightning)
      fx.flecks(star, x, base + 0.7 * size, z, GOLD, great ? 3 : 2, {
        sides: true, from: 3.4 * size, size: 0.34 * size,
        speed: 2.6, up: 4.5, fall: 6, time: 0.65, delay: 0.18,
      });
  }

  /** Put the beam and its light behind the tumble. Let the turf carry the
   * shock, with the sparks low and to the sides. */
  function strike(x: number, z: number, size: number, { camera, reduce }: Frame, blocked = false) {
    if (reduce) {
      if (blocked) fx.icon(cell("power-lightning"), x, ground(x, z) + 3.6, z, 2, { time: 1.1, vy: 0 });
      return;
    }
    const dx = x - camera.position.x, dz = z - camera.position.z;
    const back = (4.6 + size * 0.45) / (Math.hypot(dx, dz) || 1);
    // Its tip lands behind one shoulder so the body and bolt read separately.
    const beside = 2.5 * size;
    const bx = x + dx * back + right.x * beside, bz = z + dz * back + right.z * beside;
    const by = ground(bx, bz);
    fx.bolt(bx, bz, { time: 0.6, width: 3.45 });
    fx.column(bx, bz, 27, 5.2, "#8a63ff", { time: 0.64, opacity: 0.55 });
    fx.glow(bx, by + 1.4, bz, 7.5, "#ffd25a", { time: 0.44, opacity: 0.68 });
    fx.wave(x, z, "#fff3ba", 2.6 * size, 7.5, { time: 0.59, width: 0.62 });
    fx.wave(x, z, "#a58aff", 3.4 * size, 6.4, { time: 0.65, width: 0.52, delay: 0.08 });
    fx.rays(streak, bx, by + 0.4, bz, "#ffe45c", 6, 3.4 * size, 6.5 * size, 0.72,
      { time: 0.32, delay: 0.025 });
    fx.flecks(star, x, ground(x, z) + 1.0, z, "#ffe45c", 4, {
      sides: true, from: 3.45 * size, size: 0.47 * size, speed: 3.1, up: 5.5, time: 0.6,
      delay: 0.095,
    });
  }

  /** The player is out: one large, clear star at the place where it happened. */
  function ownExit(x: number, z: number) {
    const y = ground(x, z) + 1.35;
    fx.spike(x, y, z, 5.6, "#0e2336", { time: 0.55, push: -1.2 });
    fx.spike(x, y, z, 4.4, "#ff5a3c", { time: 0.5, push: -1, turn: 0.4 });
    fx.wave(x, z, "#ffffff", 0.8, 6, { time: 0.6, width: 0.9 });
    puffs(x, z, "#f6f1df", 8, 0.75, 8, 1.1);
  }

  const ownHit = (e: GameEvent) => e.kind === "out" && e.source === 0 && e.player !== 0;

  function play(e: GameEvent, frame: Frame, featured: boolean) {
    const { game, elapsed, reduce } = frame;
    switch (e.kind) {
      case "power":
        if (!e.power) break;
        // A protected rival stays in, but the strike was real, so it shows as well.
        if (e.power === "lightning" && e.source === 0)
          for (const { id, result } of e.targets ?? []) {
            if (result === "out") continue;
            const p = game.players[id]!;
            const { x, z, color } = p;
            strike(x, z, playerScale(p), frame, true);
            beacons.strikes.add({ x, z, color }, true, true);
          }
        if (e.source !== undefined) {
          beacons.badge(e.player, elapsed);
          powers.use(e, frame);
        }
        if (e.power === "lightning" && !reduce) storm = 1;
        break;
      case "pickup":
      case "steal":
        if (e.text !== "+1 point! +1 energy" && Math.hypot(e.x - frame.hero.x, e.z - frame.hero.z) < 30)
          comics.spawn("pickup", e.x, ground(e.x, e.z) + 1.1, e.z);
        break;
      case "out": {
        if (ownHit(e)) {
          const struck = game.events.some((o) => o.power === "lightning" &&
            o.targets?.some((target) => target.id === e.player && target.result === "out"));
          if (struck) strike(e.x, e.z, playerScale(game.players[e.player]!), frame);
          bigHit(e, frame, featured, struck);
          const place = { x: e.x, z: e.z, color: game.players[e.player]!.color };
          if (struck && findEdge(frame, place, strikeSpot).inside)
            strikeJerseys.push({ ...place, at: elapsed + LOOSE_BALL_DELAY });
          else
            beacons.strikes.add(place, struck);
        } else if (e.player === 0) ownExit(e.x, e.z);
        break;
      }
      case "wreck":
        wrecks.spawn(e.x, e.z);
        if (e.player === 0 && frame.hero.id === 0) {
          const y = ground(e.x, e.z) + 1.3;
          fx.comets(e.x, y, e.z, 0, "#ffd34d", 5, star, streak, 0.55);
          fx.icon(bolt, e.x, y + 1.6, e.z, 1.3, { time: 0.8, vy: 1.6, delay: 0.12 });
        }
        break;
    }
  }

  return {
    comics,
    /** All models are in the scene from the start, so nothing is left to do. */
    prime() {},
    reset() {
      auras.reset();
      lastHit = -9;
      storm = 0;
      strikeJerseys.length = 0;
    },
    draw(frame: Frame) {
      const { game, dt, mood } = frame;
      // If one shot hits two rivals, give the star to one the child can see.
      const featured = game.events.find((e) => ownHit(e) && findEdge(frame, e, strikeSpot).inside)
        ?? game.events.find(ownHit);
      for (const e of game.events) play(e, frame, e === featured);
      powers.remember(frame);
      auras.draw(frame);
      // Keep a large jersey off the tumble. If the rival leaves the view,
      // show the edge cue right away.
      let waiting = 0;
      for (const jersey of strikeJerseys) {
        if (frame.elapsed >= jersey.at || !findEdge(frame, jersey, strikeSpot).inside)
          beacons.strikes.add(jersey, true);
        else
          strikeJerseys[waiting++] = jersey;
      }
      strikeJerseys.length = waiting;
      beacons.strikes.draw(frame);
      // The sky holds its breath: dark at once, and light again within a second.
      storm = Math.max(0, storm - Math.max(0, dt) / 1.05);
      const dark = Math.min(1, storm * 2);
      lightUniforms.uGrade.value.x = mood.grade.exposure * (1 - 0.6 * dark);
    },
    dispose() {},
  };
}

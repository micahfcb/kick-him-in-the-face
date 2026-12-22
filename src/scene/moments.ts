import type * as T from "three";
import { teams } from "../cities.ts";
import { comicEffects } from "../effects.ts";
import { ground } from "../field.ts";
import type { GameEvent } from "../game.ts";
import { wreckVisuals } from "../wreck.ts";
import { aurasView } from "./action-auras.ts";
import { cell } from "./action-kit.ts";
import { powerMoments } from "./action-powers.ts";
import type { beaconsView } from "./beacons.ts";
import type { Frame } from "./frame.ts";
import { lightUniforms } from "./light.ts";
import type { Particles } from "./particles.ts";

/** Only the first of several quick hits gets the great star. */
const CHAIN = 1.2;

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
  let lastHit = -9,
    storm = 0;

  /** The player knocked somebody out: the best moment of the game. A white
   * frame, a star in the colors of the rival, a wave through the grass, and
   * gold that flies home. The star stands behind the rival and hides nobody. */
  function bigHit(e: GameEvent, { game, hero, elapsed, reduce }: Frame) {
    const p = game.players[e.player]!,
      { x, z } = e,
      y = ground(x, z) + 1.35,
      accent = teams[p.team]?.accent ?? "#ffffff";
    const chained = elapsed - lastHit < CHAIN;
    lastHit = elapsed;
    if (chained) {
      // One great star at a time. The next ones stay small and leave the pitch free.
      fx.spike(x, y, z, 3.3, p.color, { time: 0.4, push: -1 });
      fx.spike(x, y, z, 2, "#fff7d6", { time: 0.32, push: -0.8, turn: 0.5 });
      fx.wave(x, z, "#ffffff", 0.6, 3.6, { time: 0.4, width: 0.6 });
      fx.flecks(star, x, y + 0.4, z, "#ffd23e", 3, { size: 0.55, speed: 4, up: 7, time: 0.8 });
      if (hero.id === 0 && hero.alive) fx.comets(x, y, z, 0, "#ffd34d", 3, star, streak, 0.45);
      return;
    }
    // Impact frame: navy lines and a flat white star.
    if (!reduce) fx.spike(x, y, z, 7.6, "#ffffff", { time: 0.055, push: -1.3 });
    fx.rays(streak, x, y, z, "#0e2336", 9, 2.6, 6.6, 0.85, { time: 0.1 });
    fx.spike(x, y, z, 6.8, p.color, { time: 0.5, push: -1.3, delay: 0.04 });
    fx.spike(x, y, z, 4.9, accent, { time: 0.44, push: -1.15, turn: 0.35, delay: 0.05 });
    fx.spike(x, y, z, 2.9, "#fff7d6", { time: 0.34, push: -1, turn: 0.8, delay: 0.06 });
    fx.rays(streak, x, y, z, "#fff4c2", 9, 2.6, 7, 0.75, { time: 0.3, delay: 0.05 });
    fx.glow(x, y, z, 9, p.color, { time: 0.35, opacity: 0.7 });
    fx.wave(x, z, "#ffffff", 0.8, 9, { time: 0.6, width: 1.3 });
    fx.wave(x, z, p.color, 0.5, 6, { time: 0.55, width: 0.9, delay: 0.07 });
    puffs(x, z, "#f6f1df", 8, 0.75, 10, 1.3);
    fx.flecks(blade, x, y - 1, z, "#7ccf4e", 10, { size: 0.42, width: -1, speed: 7, up: 7, time: 0.9 });
    fx.flecks(paper, x, y, z, p.color, 7, { size: 0.36, width: -1, speed: 6, up: 9, time: 1.2, fall: 9 });
    fx.flecks(star, x, y + 0.4, z, "#ffd23e", 6, { size: 0.72, speed: 5.5, up: 8, time: 1 });
    if (hero.id === 0 && hero.alive) {
      fx.comets(x, y, z, 0, "#ffd34d", 5, star, streak, 0.55);
      fx.icon(bolt, x, y + 1.4, z, 1.3, { time: 0.8, vy: 1.6, delay: 0.12 });
    }
  }

  /** Lightning Strike: the light goes, a painted bolt falls from the clouds,
   * and a ring of light runs over the turf. */
  function strike(x: number, z: number, first: boolean, reduce: boolean) {
    const y = ground(x, z);
    if (reduce) {
      // A still picture tells the same without any flash.
      fx.spike(x, y + 0.9, z, 4.3, "#8d6bff", { time: 0.6, push: -1.2 });
      fx.icon(cell("power-lightning"), x, y + 3.6, z, 2, { time: 1.1 });
      return;
    }
    fx.bolt(x, z, { time: 0.62 });
    fx.column(x, z, 34, 6, "#8a63ff", { time: 0.7, opacity: 0.7 });
    fx.glow(x, y + 1.4, z, 11, "#ffd25a", { time: 0.45, opacity: 0.8 });
    fx.spike(x, y + 0.9, z, 6.2, "#8d6bff", { time: 0.5, push: -1.2 });
    fx.spike(x, y + 0.9, z, 4.3, "#ffe45c", { time: 0.45, push: -1, turn: 0.4 });
    fx.wave(x, z, "#fff6c8", 1, 11, { time: 0.75, width: 1.5 });
    fx.wave(x, z, "#a58aff", 0.6, 7.5, { time: 0.7, width: 0.9, delay: 0.1 });
    fx.rays(streak, x, y + 0.4, z, "#ffe45c", 10, 2, 8, 0.95);
    puffs(x, z, "#574a7d", 8, 0.95, 8, 1.2);
    if (first) fx.flecks(star, x, y + 1.5, z, "#ffe45c", 6, { size: 0.7, speed: 6, up: 8 });
  }

  /** The player is out: one large, clear star at the place where it happened. */
  function ownExit(x: number, z: number) {
    const y = ground(x, z) + 1.35;
    fx.spike(x, y, z, 5.6, "#0e2336", { time: 0.55, push: -1.2 });
    fx.spike(x, y, z, 4.4, "#ff5a3c", { time: 0.5, push: -1, turn: 0.4 });
    fx.wave(x, z, "#ffffff", 0.8, 6, { time: 0.6, width: 0.9 });
    puffs(x, z, "#f6f1df", 8, 0.75, 8, 1.1);
  }

  function play(e: GameEvent, frame: Frame) {
    const { game, elapsed, reduce } = frame;
    switch (e.kind) {
      case "kick": {
        // Offset the arc to the kicking foot, even for a rival facing across the pitch.
        const p = game.players[e.player]!;
        const x = e.x + p.dx * 0.52 - p.dz * 0.36;
        const z = e.z + p.dz * 0.52 + p.dx * 0.36;
        comics.spawn("kick", x, ground(x, z) + 0.42, z);
        break;
      }
      case "power":
        if (!e.power) break;
        // A protected rival stays in, but the strike was real, so it shows as well.
        if (e.source === 0)
          for (const { id, result } of e.targets ?? []) {
            if (result === "out") continue;
            const { x, z, color } = game.players[id]!;
            strike(x, z, false, reduce);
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
        if (Math.hypot(e.x - frame.hero.x, e.z - frame.hero.z) < 30)
          comics.spawn("pickup", e.x, ground(e.x, e.z) + 1.1, e.z);
        break;
      case "out": {
        const struck = game.events.some((o) => o.power === "lightning");
        if (struck && e.source === 0)
          strike(e.x, e.z, game.events.find((o) => o.kind === "out") === e, reduce);
        else if (e.source === 0 && e.player !== 0) bigHit(e, frame);
        if (e.source === 0 && e.player !== 0)
          beacons.strikes.add({ x: e.x, z: e.z, color: game.players[e.player]!.color }, struck);
        else if (e.player === 0) ownExit(e.x, e.z);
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
    },
    draw(frame: Frame) {
      const { game, dt, mood } = frame;
      for (const e of game.events) play(e, frame);
      powers.remember(frame);
      auras.draw(frame);
      beacons.strikes.draw(frame);
      // The sky holds its breath: dark at once, and light again within a second.
      storm = Math.max(0, storm - Math.max(0, dt) / 1.05);
      const dark = Math.min(1, storm * 2);
      lightUniforms.uGrade.value.x = mood.grade.exposure * (1 - 0.6 * dark);
    },
    dispose() {},
  };
}

import * as T from "three";
import { teams } from "../cities.ts";
import { ground } from "../field.ts";
import { boomerangs } from "../game/balls.ts";
import type { Ball } from "../game.ts";
import { BALL_RADIUS, ballRenderScale } from "../visual-scale.ts";
import { Batch } from "./batch.ts";
import {
  ballGeometry, ballLook, ballMaterial, boomerangGeometry, dangerGeometry, LOOSE, trailParts,
} from "./cast-ball.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import type { Actor } from "./players.ts";
import { gold, ringGeometry, ringMaterial, swatch, white } from "./parts.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { inkMaterial, toon } from "./toon.ts";

const GIANT_RADIUS = 0.55;
/** Seconds that a ball needs to roll from where it lay to the boot. */
const CATCH = 0.11;
/** A recalled ball comes in from here, however far away it was. */
const CATCH_FROM = 3;
const DANGER = "#ff3b22", MINE = "#ffe27a";

/** The white ball with dark pentagons, shared by the match balls and Mini Balls. */
export function footballParts() {
  const shell = ballGeometry(), material = ballMaterial();
  return {
    shell,
    material,
    /** A separate plain ball. */
    make() {
      const ball = new T.Group();
      ball.add(new T.Mesh(shell, material));
      return ball;
    },
  };
}
type FootballParts = ReturnType<typeof footballParts>;

export function ballsView(
  scene: T.Scene,
  football: FootballParts,
  shadows: ShadowMaterials,
  particles: Particles,
) {
  const shells = new Batch(scene, football.shell.clone(), football.material, 16, {
    name: "ballShell",
    values: true,
    outline: inkMaterial({ width: 1.5 }),
  });
  shells.mesh.castShadow = true;
  shells.mesh.customDepthMaterial = shadows.batched;
  const danger = new Batch(
    scene,
    dangerGeometry(ringGeometry(0.66, 0.12, 28)),
    ringMaterial({ onTurf: true, color: DANGER, glows: 0.5 }),
    16,
    { name: "ballDanger", renderOrder: 2 },
  );
  const streak = trailParts();
  const trails = new Batch(scene, streak.geometry, streak.material, 16, {
    name: "ballTrail",
    values: true,
  });
  const wings = new Batch(
    scene,
    boomerangGeometry(),
    toon({ color: "#ffc933", gloss: 0.6, glow: "#ffb01f", glowPower: 0.35 }),
    4,
    { name: "boomerang" },
  );
  const batches = [shells, danger, trails, wings];
  type Visual = {
    place: T.Object3D;
    /** Where it lay in the last frame, for true rolling. */
    last: T.Vector3;
    holder: number | null;
    release: number;
    /** 0 when somebody just won the ball, 1 when it lies at the boot. */
    caught: number;
    from: T.Vector3;
    /** The place at the boot, also while the ball is still on its way there. */
    boot: T.Vector3;
    speed: number;
    heading: number;
    /** Seconds since the last bump, and its strength. */
    bump: number;
    force: number;
  };
  const visuals: Visual[] = [];
  const spot = new T.Object3D(), rollAxis = new T.Vector3();
  const stretch = new T.Matrix4(), turn = new T.Matrix4(), matrix = new T.Matrix4();

  function dribble(place: T.Object3D, b: Ball, frame: Frame, actor: Actor) {
    const { game, reduce } = frame;
    const holder = game.players[b.holder!]!,
      { pose } = actor,
      scale = actor.body.scale.x,
      radius = b.giant ? GIANT_RADIUS : BALL_RADIUS;
    const rolling = reduce ? 0 : pose.strength;
    const tap = 0.5 - 0.5 * Math.cos(pose.phase * 2);
    const reach = (0.65 + tap * 0.27 * rolling) * scale;
    let x = holder.x - holder.dz * 0.46 * scale + holder.dx * reach,
      z = holder.z + holder.dx * 0.46 * scale + holder.dz * reach;
    const keepInside = Math.min(
      1,
      (game.radius - 0.43) / Math.max(0.001, Math.hypot(x, z)),
    );
    x *= keepInside;
    z *= keepInside;
    place.position.set(x, ground(x, z) + radius + tap * rolling * 0.038, z);
  }

  /** Bring a ball that was just won to the moving boot with a little hop. */
  function settle(v: Visual, dt: number, reduce: boolean) {
    const at = v.place.position;
    v.boot.copy(at);
    if (v.caught >= 1) return;
    v.caught = Math.min(1, v.caught + dt / CATCH);
    const left = (1 - v.caught) ** 2;
    at.lerp(v.from, left);
    if (!reduce)
      at.y += Math.sin(v.caught * Math.PI) * Math.min(0.24, v.boot.distanceTo(v.from) * 0.13);
  }

  /** Turn the ball by the ground it covered. */
  function roll(v: Visual, radius: number) {
    const dx = v.place.position.x - v.last.x, dz = v.place.position.z - v.last.z,
      far = Math.hypot(dx, dz);
    if (far > 0.0001 && far < 2)
      v.place.rotateOnWorldAxis(rollAxis.set(dz / far, 0, -dx / far), far / radius);
  }

  /** Long and thin in flight, flat for a moment after a bump. */
  function squash(v: Visual, b: Ball, dt: number) {
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > 0.5) {
      const heading = Math.atan2(b.vx, b.vz);
      const turned = Math.abs(Math.atan2(Math.sin(heading - v.heading), Math.cos(heading - v.heading)));
      if (dt > 0 && v.speed > 6 && (turned > 0.5 || speed < v.speed * 0.6)) {
        v.bump = 0;
        v.force = Math.min(1, v.speed / 18);
      }
      v.heading = heading;
    }
    v.speed = speed;
    v.bump += dt;
    const flat = v.force * 0.42 * Math.exp(-9 * v.bump) * Math.cos(v.bump * 30);
    return Math.max(0, Math.min(1, (speed - 8) / 12)) * 0.16 - flat;
  }

  return {
    reset() {
      visuals.length = 0;
    },
    draw(frame: Frame, actors: Actor[]) {
      const { game, hero, dt, reduce, elapsed } = frame;
      for (const b of batches) b.begin();
      for (let i = 0; i < game.balls.length; i++) {
        const b = game.balls[i]!;
        let v = visuals[i];
        if (!v) {
          v = visuals[i] = {
            place: new T.Object3D(),
            last: new T.Vector3(1e6, 0, 0),
            holder: b.holder,
            release: 1,
            caught: 1,
            from: new T.Vector3(),
            boot: new T.Vector3(),
            speed: 0,
            heading: 0,
            bump: 9,
            force: 0,
          };
          v.place.rotation.set(i * 1.3, i * 0.7, 0.4);
        }
        const { place } = v, radius = b.giant ? GIANT_RADIUS : BALL_RADIUS;
        // Ease the hero's shot out of the dribble instead of jumping.
        if (v.holder === hero.id && b.holder === null) {
          v.release = 0;
          // Also when the ball was still on its way, so every shot leaves the boot.
          v.from.copy(v.boot);
        }
        const won = b.holder !== null && b.holder !== v.holder;
        v.holder = b.holder;
        if (b.holder !== null) {
          if (won) v.from.copy(place.position);
          dribble(place, b, frame, actors[b.holder]!);
          if (won) {
            v.caught = 0;
            const far = v.from.distanceTo(place.position);
            if (far > CATCH_FROM) v.from.sub(place.position).setLength(CATCH_FROM).add(place.position);
          }
          settle(v, Math.max(0, dt), reduce);
        } else {
          v.release = Math.min(1, v.release + Math.max(0, dt) / 0.13);
          place.position.set(b.x, ground(b.x, b.z) + radius, b.z);
          if (v.release < 1) place.position.lerp(v.from, 1 - v.release);
        }
        if (dt > 0 && !(reduce && b.holder !== null)) roll(v, radius);
        v.last.copy(place.position);
        const long = reduce || b.holder !== null ? 0 : squash(v, b, Math.max(0, dt));
        place.scale.setScalar(ballRenderScale(b.giant));
        place.updateMatrix();
        matrix.copy(place.matrix);
        if (Math.abs(long) > 0.004) {
          // Stretch along the way of the ball, whatever its own rotation is.
          matrix.setPosition(0, 0, 0);
          matrix.premultiply(turn.makeRotationY(-v.heading))
            .premultiply(stretch.makeScale(1 - long * 0.5, 1 - long * 0.5, 1 + long))
            .premultiply(turn.makeRotationY(v.heading))
            .setPosition(place.position);
        }

        const owner = b.holder ?? b.owner,
          team = owner === null ? undefined : game.players[owner];
        const armed = b.holder === null ? null : team?.armed;
        shells.add(
          matrix,
          swatch(team?.color ?? white),
          team
            ? ballLook(swatch(teams[team.team]?.accent ?? white), b.giant || armed === "thunder", b.hot)
            : LOOSE,
        );
        if (armed === "boomerang" || boomerangs.has(b)) {
          spot.position.copy(place.position);
          spot.position.y += 0.03;
          spot.rotation.set(0.2, reduce ? 0 : -elapsed * (armed ? 5 : 24), 0);
          spot.scale.setScalar(armed ? 0.5 : 0.72);
          spot.updateMatrix();
          wings.add(spot.matrix);
        }
        if (!b.hot || frame.show) continue;
        const mine = b.owner === hero.id;
        spot.rotation.set(0, Math.atan2(-b.vx, -b.vz), 0);
        if (!mine) {
          spot.position.set(b.x, 0.09, b.z);
          spot.scale.setScalar(b.giant ? 1.7 : 1);
          spot.updateMatrix();
          danger.add(spot.matrix);
        }
        const length = Math.min(1, Math.hypot(b.vx, b.vz) / 17) * Math.min(1, v.release + 0.25);
        spot.position.copy(place.position);
        spot.scale.set(radius * 0.94, radius * 0.94, (mine ? 1.9 : 1.7) * length * (b.giant ? 1.7 : 1));
        spot.updateMatrix();
        trails.add(spot.matrix, swatch(mine ? MINE : DANGER), mine ? 0 : 1);
        if (dt > 0 && Math.random() < 0.22)
          particles.burst(b.x, b.z, mine ? gold : "#ff681f", 1);
      }
      for (const b of batches) b.end();
    },
  };
}

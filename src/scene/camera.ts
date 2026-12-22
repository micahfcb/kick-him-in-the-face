import * as T from "three";
import { playerScale, type Game, type Player } from "../game.ts";
import { ground } from "../field.ts";
import { followPosition, framing } from "../framing.ts";

/** How fast the view closes on the player's heading, per second. The heading
 * already turns smoothly, so this only softens the start and end of a turn. */
const TURN_RATE = 30,
  SURVIVOR_TURN_RATE = 3;

/** Small life in the lens, none of it with reduced motion. A push toward a hit
 * lasts 0.3 s, a shake 0.35 s, and a sprint opens the view by a few degrees.
 * They never turn the view, so the framing and the quick turns stay. */
function lens() {
  let push = 0,
    shake = 0,
    dip = 0,
    rush = 0,
    clock = 0,
    grown = false;
  return {
    fov: 0,
    ahead: 0,
    side: 0,
    up: 0,
    clear() {
      push = shake = dip = rush = 0;
      this.fov = this.ahead = this.side = this.up = 0;
    },
    update(game: Game, hero: Player, dt: number) {
      for (const e of game.events) {
        const far = Math.hypot(e.x - hero.x, e.z - hero.z);
        if (e.kind === "out") {
          if (e.source === 0 && e.player !== 0) push = 1;
          else if (e.player === 0) shake = 1;
        } else if (e.kind === "wreck" && far < 22) shake = Math.max(shake, 1 - far / 30);
        else if (e.kind === "crate" && e.source === 1 && far < 16) dip = 0.7;
        else if (e.kind === "power" && e.player === hero.id && (e.power === "warp" || e.power === "grow")) dip = 1;
      }
      if (grown && hero.grow <= 0) dip = 0.6;
      grown = hero.grow > 0;
      clock += dt;
      push = Math.max(0, push - dt / 0.3);
      shake = Math.max(0, shake - dt / 0.35);
      dip = Math.max(0, dip - dt / 0.32);
      rush += ((hero.speed > 0 && hero.moving ? 1 : 0) - rush) * (1 - Math.exp(-dt * 5));
      const punch = push * push * (3 - 2 * push);
      this.fov = rush * 3.5 - punch * 2.4;
      this.ahead = punch * 0.45;
      this.side = Math.sin(clock * 52) * 0.1 * shake * shake;
      this.up = Math.sin(clock * 67) * 0.09 * shake * shake - Math.sin(dip * Math.PI) * 0.2;
    },
  };
}

/** Third-person view over the right shoulder. */
export function followCamera() {
  const camera = new T.PerspectiveCamera(55, 1, 0.1, 360);
  const follow = new T.Vector3(),
    desired = new T.Vector3();
  const frustum = new T.Frustum(),
    projection = new T.Matrix4();
  let yaw = 0,
    ready = false,
    scale = 1,
    watched = -1,
    wide = 55;
  const life = lens();
  return {
    camera,
    frustum,
    /** Jump to the player on the next frame. */
    snap() {
      ready = false;
      life.clear();
    },
    resize(width: number, height: number) {
      camera.aspect = width / Math.max(1, height);
      camera.fov = wide = framing(width, height).fov;
      camera.updateProjectionMatrix();
    },
    update(
      game: Game,
      hero: Player,
      dt: number,
      reduce: boolean,
      width: number,
      height: number,
    ) {
      const step = Math.max(0, dt);
      if (watched !== hero.id) {
        ready = false;
        scale = playerScale(hero);
        watched = hero.id;
      }
      scale = T.MathUtils.lerp(
        scale,
        playerScale(hero),
        reduce ? 1 : 1 - Math.exp(-step * 8),
      );
      const framingScale = 0.6 + scale * 0.4;
      desired.set(hero.x, ground(hero.x, hero.z), hero.z);
      const heading = hero.id === 0 ? game.yaw : Math.atan2(hero.dx, -hero.dz);
      if (!ready || reduce || follow.distanceToSquared(desired) > 144) {
        followPosition(follow, desired, dt, true);
        yaw = heading;
        ready = true;
      } else {
        followPosition(follow, desired, dt);
        const delta = Math.atan2(
          Math.sin(heading - yaw),
          Math.cos(heading - yaw),
        );
        yaw +=
          delta *
          (1 -
            Math.exp(-step * (hero.id === 0 ? TURN_RATE : SURVIVOR_TURN_RATE)));
      }
      const forwardX = Math.sin(yaw),
        forwardZ = -Math.cos(yaw),
        view = framing(width, height),
        behind = view.behind * 0.7 * framingScale;
      if (reduce) life.clear();
      else if (step > 0) life.update(game, hero, step);
      // Both points move together, so the direction of the view never changes.
      const x = follow.x + forwardX * life.ahead - forwardZ * (1.65 + life.side),
        y = follow.y + life.up,
        z = follow.z + forwardZ * life.ahead + forwardX * (1.65 + life.side);
      camera.position.set(x - forwardX * behind, y + view.eye * 0.8 * framingScale, z - forwardZ * behind);
      camera.lookAt(x + forwardX * view.ahead, y + view.target * scale, z + forwardZ * view.ahead);
      if (Math.abs(camera.fov - wide - life.fov) > 0.001) {
        camera.fov = wide + life.fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
    },
  };
}

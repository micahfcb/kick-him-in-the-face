import * as T from "three";
import { comicEffects } from "../src/effects.ts";
import { createGame, type Car, type Game } from "../src/game.ts";
import { ballsView, footballParts } from "../src/scene/balls.ts";
import { followCamera } from "../src/scene/camera.ts";
import { carsView } from "../src/scene/cars.ts";
import type { Frame } from "../src/scene/frame.ts";
import { goalsView } from "../src/scene/goals.ts";
import { moodFor } from "../src/scene/mood.ts";
import { particleBursts } from "../src/scene/particles.ts";
import { pickupsView } from "../src/scene/pickups.ts";
import { playersView } from "../src/scene/players.ts";
import { STEPS } from "../src/scene/quality.ts";
import { shadowMaterials } from "../src/scene/shadows.ts";

/** All views that need no WebGL, driven like the real scene. */
export function stage(game: Game = createGame()) {
  const scene = new T.Scene(),
    shadows = shadowMaterials(),
    view = followCamera(),
    particles = particleBursts(scene, () => false),
    comics = comicEffects(particles),
    players = playersView(scene, shadows, comics, particles),
    balls = ballsView(scene, footballParts(), shadows, particles),
    pickups = pickupsView(scene, shadows, particles),
    cars = carsView(scene, shadows, particles),
    goals = goalsView(scene, shadows);
  view.resize(1280, 800);
  players.cast(game.players);
  const draw = (dt = 1 / 60) => {
    const hero = game.players[0]!;
    view.update(game, hero, dt, false, 1280, 800);
    const frame: Frame = {
      game,
      dt,
      elapsed: 1,
      reduce: false,
      hero,
      camera: view.camera,
      frustum: view.frustum,
      width: 1280,
      height: 800,
      detail: STEPS[0]!,
      mood: moodFor(0),
      show: null,
    };
    players.draw(frame);
    balls.draw(frame, players.actors);
    cars.draw(frame);
    pickups.draw(frame);
    goals.draw(frame);
    particles.draw(frame);
  };
  const batch = (name: string) => scene.getObjectByName(name) as T.InstancedMesh;
  return { scene, game, draw, batch, players, cars, pickups, view, particles };
}
export const count = (root: T.Object3D) => {
  let n = 0;
  root.traverse(() => n++);
  return n;
};
export const car = (x: number, z: number, variant: Car["variant"]): Car => ({
  variant,
  x,
  z,
  dx: 0,
  dz: 1,
  warning: 2,
  target: 1,
});

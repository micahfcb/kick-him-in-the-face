import * as T from "three";
import { showView } from "./scene/action-show.ts";
import { aerialVisuals } from "./aerial.ts";
import type { Game } from "./game.ts";
import { handShots } from "./hand-shots.ts";
import { arenaView } from "./scene/arena.ts";
import { ballsView, footballParts } from "./scene/balls.ts";
import { beaconsView } from "./scene/beacons.ts";
import { followCamera } from "./scene/camera.ts";
import { carsView } from "./scene/cars.ts";
import type { Frame } from "./scene/frame.ts";
import { goalsView } from "./scene/goals.ts";
import { guidesView } from "./scene/guides.ts";
import { momentsView } from "./scene/moments.ts";
import { particleBursts } from "./scene/particles.ts";
import { framePipeline } from "./scene/pipeline.ts";
import { pickupsView } from "./scene/pickups.ts";
import { playersView } from "./scene/players.ts";
import { createRenderer, qualityControl } from "./scene/quality.ts";
import { release } from "./scene/release.ts";
import { shadowMaterials } from "./scene/shadows.ts";
import { revealAll, warmUp } from "./scene/warm-up.ts";
import { venueView } from "./scene/venue.ts";
import { createWorld } from "./scene/world.ts";

/** The 3D match. Draws the simulation and never changes it.
 *
 * `draw` works at any time. Call `prepare` first, behind a loading screen, to
 * compile the shaders without blocking the page. */
export function createScene(canvas: HTMLCanvasElement) {
  const renderer = createRenderer(canvas);
  const scene = new T.Scene();
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const shadows = shadowMaterials();
  const world = createWorld(scene);
  const view = followCamera();
  const quality = qualityControl(renderer, view.resize);
  const pipeline = framePipeline(renderer);
  const venue = venueView(scene);
  const arena = arenaView(scene);
  const goals = goalsView(scene, shadows);
  const guides = guidesView(scene);
  const fx = new T.Group();
  scene.add(fx);
  const particles = particleBursts(fx, () => motionPreference.matches);
  const beacons = beaconsView(scene);
  const moments = momentsView(scene, fx, particles, beacons);
  const players = playersView(scene, shadows, moments.comics, particles);
  const football = footballParts();
  const balls = ballsView(scene, football, shadows, particles);
  const pickups = pickupsView(scene, shadows, particles);
  const cars = carsView(scene, shadows, particles);
  const aerial = aerialVisuals(scene, shadows.solid);
  const show = showView(scene, particles, shadows);
  const drawHands = handShots(fx, football.make);

  let shown: Game | null = null,
    warm = false,
    disposed = false,
    elapsed = 0;
  let party: Frame["show"] = null;
  let frame: Frame | undefined;
  const sight = new T.Matrix4();

  /** Build what this round needs. Does nothing while the round stays the same. */
  function open(game: Game) {
    if (shown !== game) {
      shown = game;
      for (const v of [moments, particles, beacons, balls, pickups, cars, show])
        v.reset();
      // Kits belong to a cup, so the next round reuses every athlete.
      players.cast(game.players);
      view.snap();
    }
    const city = game.route[game.round - 1]!;
    if (world.visit(city)) {
      venue.visit(city, world.mood);
      balls.reset();
      view.snap();
    }
  }

  function look(game: Game, dt: number): Frame {
    const hero = game.players[game.watch ?? 0] ?? game.players[0]!;
    const { width, height, detail } = quality.state;
    const next = {
      game,
      dt,
      elapsed,
      reduce: motionPreference.matches,
      hero,
      camera: view.camera,
      frustum: view.frustum,
      width,
      height,
      detail,
      mood: world.mood,
      show: party,
    };
    frame = frame ? Object.assign(frame, next) : next;
    view.update(game, hero, dt, next.reduce, width, height);
    show.begin(frame);
    if (party) {
      view.camera.updateMatrixWorld();
      view.frustum.setFromProjectionMatrix(
        sight.multiplyMatrices(
          view.camera.projectionMatrix,
          view.camera.matrixWorldInverse,
        ),
      );
    }
    return frame;
  }

  /** Compile and upload everything that can appear, before play needs it. */
  function warmAll() {
    if (warm) return;
    warm = true;
    moments.prime();
    warmUp(renderer, scene, view.camera);
    pipeline.warm();
    moments.reset();
  }

  function render(game: Game, dt: number) {
    quality.update(document.hidden ? 0 : dt);
    elapsed += Math.min(dt, 0.06);
    open(game);
    const f = look(game, dt);
    warmAll();
    world.light(f.hero, f.camera, dt, f.reduce);
    venue.draw(f);
    arena.draw(f);
    goals.draw(f);
    players.draw(f);
    balls.draw(f, players.actors);
    drawHands(game, players.actors, f.camera, f.reduce);
    aerial.draw(game, elapsed, f.reduce);
    cars.draw(f);
    pickups.draw(f);
    guides.draw(f);
    moments.draw(f);
    show.draw(f, players.actors);
    particles.draw(f);
    quality.shadows(dt === 0);
    beacons.draw(f, players.actors);
    pipeline.render(scene, f.camera, f.mood.glow * quality.state.glow);
  }

  function draw(game: Game, dt: number) {
    if (party) view.snap();
    party = null;
    render(game, dt);
  }

  return {
    draw,
    /** Draw the show behind the results, instead of draw(). */
    celebrate(game: Game, dt: number, { cup }: { cup: boolean }) {
      if (party?.cup !== cup) party = { cup, age: 0 };
      party.age += Math.max(0, dt);
      render(game, dt);
    },
    /** Multiply the simulation's step by this, but not the scene's. */
    tempo: () =>
      motionPreference.matches || party
        ? 1
        : T.MathUtils.clamp(show.tempo(), 0.2, 1),
    /** For the stage tool: hold one quality step, or -1 for automatic. */
    hold: quality.force,
    /** Optional: build the round and compile its shaders while the page stays
     * responsive, then draw the opening picture. */
    async prepare(game: Game) {
      quality.update(0);
      open(game);
      if (!warm) {
        look(game, 0);
        moments.prime();
        const restore = revealAll(scene);
        const compiled = renderer.compileAsync(scene, view.camera);
        restore();
        await compiled;
      }
      if (!disposed) draw(game, 0);
    },
    dispose() {
      disposed = true;
      for (const v of [world, venue, pipeline, players, pickups, cars, beacons, moments, aerial, show])
        v.dispose();
      shadows.dispose();
      release(scene);
      renderer.dispose();
    },
  };
}

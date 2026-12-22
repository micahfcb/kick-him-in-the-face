import { inGoal, step } from "../game.ts";
import type { Game } from "../game.ts";
import { coachFacts } from "./coach.ts";
import { createFeedback } from "./feedback.ts";
import { controlState } from "./match.ts";
import type { Match } from "./match.ts";

type Scene = {
  draw(game: Game, dt: number): void;
  dispose(): void;
  /** Compiles in the background, so the loading picture keeps moving. */
  prepare?(game: Game): Promise<void>;
  /** Slows the simulation for a moment after a great shot, from 1 down. */
  tempo?(): number;
  /** Draws the ceremony behind the results. */
  celebrate?(game: Game, dt: number, options: { cup: boolean }): void;
};

/** Start anyway if the graphics driver never reports that it is done. */
const PREPARE_LIMIT = 10_000;
/** Fast forward after a knockout. Costs under 4 ms a frame on a slow tablet. */
export const FAST = 8;
const HUD_INTERVAL = 100;
/** Let the last knockout finish on the field before showing the standings. */
const FINISH_DELAY = 1.55;
/** Let the player's own tumble finish before the camera follows a survivor. */
const WATCH_DELAY = 1.45;
/** The pictures of the cause stay on while the camera already follows a
 * survivor. The round goes on behind them, so they add no waiting. */
const CAUSE_TIME = 3.2;

/** Advances the simulation by one displayed frame. */
export function advance(match: Match, dt: number, tilt: number | null) {
  const { game, input, coach } = match;
  const me = game.players[0];
  const free = me.alive && !inGoal(game, me);
  if (!free) input.dropKick();
  const empty = me.ball === null;
  const current = input.read(tilt, free);
  if (input.steering() || current.auto) coach.did("move");
  coach.chasing(current.chase && empty, dt);
  if (current.kick && !empty && dt > 0) coach.did("kick");
  // An early Kick keeps waiting in the input until the ball is here.
  if (empty) current.kick = false;
  // Simulate through the actual presentation time. step() splits the
  // interval into collision checks no longer than 1/90 s. Quantizing
  // here to 60 Hz made every other frame repeat on 120 Hz displays.
  let remaining = dt * (!me.alive && match.fast ? FAST : 1);
  while (remaining > 0 && game.winner === null) {
    const duration = Math.min(0.25, remaining);
    step(game, current, duration);
    if (current.kick) input.dropKick();
    current.kick = false;
    remaining -= duration;
  }
  if (empty) input.waitForBall(dt);
  coach.update(coachFacts(game), dt);
}

/** Owns the animation frames and the scene of one mounted match. */
export function startLoop(
  match: Match,
  {
    createScene,
    tilt,
    onReady,
    onFinish,
    onError,
    feedback = createFeedback(match),
  }: {
    createScene: () => Scene;
    /** The tilt turn from -1 to 1, or null when tilt steering is off. */
    tilt: () => number | null;
    /** The first frame is on the canvas. */
    onReady: () => void;
    onFinish: () => void;
    onError: (stage: "open" | "play", error: unknown) => void;
    feedback?: (now: number) => void;
  },
) {
  let scene: Scene | undefined;
  let frame = 0;
  let opening = 0;
  let last = 0;
  let lastHud = 0;
  let outTime = 0;
  let finishTime = 0;
  let dirty = true;
  let drawn = false;
  let shown = "";
  /** The round whose results are on screen. A new game ends the ceremony. */
  let finished: Game | null = null;

  function followSurvivor(dt: number) {
    const { game } = match;
    if (game.players[0].alive) {
      outTime = 0;
      return;
    }
    if (outTime === 0) match.showCause = true;
    outTime += dt;
    // Switch and Fast forward end them sooner; see match.ts.
    if (outTime > CAUSE_TIME) match.showCause = false;
    if (
      game.winner === null &&
      outTime > WATCH_DELAY &&
      (!game.players[game.watch]?.alive || game.watch === 0)
    )
      game.watch = game.players.find((p) => p.alive && p.id !== 0)?.id ?? 0;
  }

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    const party = finished === match.game && !globalThis.document?.hidden;
    if (!match.running && !dirty && !party) {
      last = now;
      return;
    }
    dirty = false;
    const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
    last = now;
    try {
      if (match.running) {
        followSurvivor(dt);
        advance(match, dt * (scene!.tempo?.() ?? 1), tilt());
        feedback(now);
        finishTime = match.game.winner === null ? 0 : finishTime + dt;
        if (finishTime >= FINISH_DELAY) {
          finishTime = 0;
          match.running = false;
          finished = match.game;
          onFinish();
        }
      }
      if (finished === match.game && scene!.celebrate)
        scene!.celebrate(match.game, dt, { cup: match.game.round === 3 });
      else scene!.draw(match.game, match.running ? dt : 0);
      match.game.events.length = 0;
      if (!drawn) {
        drawn = true;
        onReady();
      }
      if (match.running) {
        const controls = controlState(match);
        if (controls !== shown || now - lastHud > HUD_INTERVAL) {
          shown = controls;
          lastHud = now;
          match.changed();
        }
      }
    } catch (error) {
      match.running = false;
      finished = null;
      onError("play", error);
    }
  }

  // Building the stadium blocks the page for a moment. Wait until the loading
  // picture is painted, so a tap on Play always gets an answer first.
  frame = requestAnimationFrame(() => {
    opening = window.setTimeout(() => {
      try {
        scene = createScene();
      } catch (error) {
        onError("open", error);
        return;
      }
      const begin = () => {
        clearTimeout(opening);
        if (scene && !frame) frame = requestAnimationFrame(animate);
      };
      frame = 0;
      if (!scene.prepare) return begin();
      opening = window.setTimeout(begin, PREPARE_LIMIT);
      scene.prepare(match.game).then(begin, (error) => {
        clearTimeout(opening);
        if (scene) onError("open", error);
      });
    });
  });
  const redraw = () => {
    dirty = true;
  };
  window.addEventListener("resize", redraw);

  return {
    /** Draws one frame even when the match is paused. */
    redraw,
    dispose() {
      cancelAnimationFrame(frame);
      clearTimeout(opening);
      window.removeEventListener("resize", redraw);
      scene?.dispose();
      scene = undefined;
    },
  };
}

import test from "node:test";
import assert from "node:assert/strict";
import { coachCue } from "../src/loop/coach.ts";
import { createFeedback } from "../src/loop/feedback.ts";
import { advance, startLoop } from "../src/loop/loop.ts";
import { createMatch } from "../src/loop/match.ts";
import { balls, kick } from "../src/game/balls.ts";
import { handPowers } from "../src/game/powers.ts";
import type { GameEvent } from "../src/game.ts";

/** Runs animation frames and timers by hand. */
function fakeBrowser(t: { after(f: () => void): void }) {
  const real = globalThis as Record<string, unknown>;
  const names = ["window", "requestAnimationFrame", "cancelAnimationFrame"];
  const old = names.map((name) => real[name]);
  let queue = new Map<number, (now: number) => void>();
  let id = 0;
  let clock = 0;
  const timers = new Map<number, { due: number; run: () => void }>();
  const request = (f: (now: number) => void) => (queue.set(++id, f), id);
  real.requestAnimationFrame = request;
  real.cancelAnimationFrame = (n: number) => queue.delete(n);
  real.window = {
    addEventListener() {},
    removeEventListener() {},
    setTimeout(run: () => void, delay = 0) {
      timers.set(++id, { due: clock + delay, run });
      return id;
    },
    clearTimeout: (n: number) => timers.delete(n),
  };
  t.after(() => names.forEach((name, i) => (real[name] = old[i])));
  return {
    frame(now: number) {
      clock = now;
      const due = [...timers].filter(([, timer]) => timer.due <= now);
      const now_ = queue;
      queue = new Map();
      now_.forEach((f) => f(now));
      for (const [n, timer] of due) if (timers.delete(n)) timer.run();
    },
    waiting: () => queue.size + timers.size,
  };
}
type Scene = ReturnType<Parameters<typeof startLoop>[1]["createScene"]>;
function mount(
  t: { after(f: () => void): void },
  extra: Partial<Scene> = {},
) {
  const browser = fakeBrowser(t);
  const match = createMatch(0, "easy");
  const log: string[] = [];
  const draws: number[] = [];
  const canvas = new EventTarget();
  const loop = startLoop(match, {
    canvas,
    onGraphics: (state) => log.push("graphics " + state),
    createScene: () => {
      log.push("open");
      return {
        draw: (_game, dt) => void draws.push(dt),
        dispose: () => void log.push("dispose"),
        ...extra,
      };
    },
    tilt: () => null,
    onReady: () => log.push("ready"),
    onFinish: () => log.push("finish"),
    onError: (stage) => log.push("error " + stage),
    feedback: () => {},
  });
  return { browser, match, log, draws, canvas, loop };
}

test("the stadium opens one painted frame after the loading picture", (t) => {
  const { browser, log, draws, loop } = mount(t);
  assert.deepEqual(log, []);
  browser.frame(0);
  assert.deepEqual(log, [], "the picture gets a frame of its own");
  browser.frame(1);
  assert.deepEqual(log, ["open"]);
  browser.frame(16);
  assert.deepEqual(log, ["open", "ready"]);
  // A paused match keeps its last picture and costs nothing.
  browser.frame(32);
  assert.equal(draws.length, 1);
  loop.redraw();
  browser.frame(48);
  assert.deepEqual(draws, [0, 0]);
  loop.dispose();
  assert.equal(browser.waiting(), 0);
  assert.equal(log.at(-1), "dispose");
});

test("the HUD hears about ten changes a second, and control changes at once", (t) => {
  const { browser, match } = mount(t);
  for (const now of [0, 1]) browser.frame(now);
  match.running = true;
  let changes = 0;
  match.subscribe(() => changes++);
  let now = 100;
  for (let i = 0; i < 60; i++) browser.frame((now += 1000 / 60));
  assert.ok(changes >= 8 && changes <= 12, `${changes} changes`);
  const before = changes;
  const me = match.game.players[0];
  me.shield = true;
  browser.frame((now += 1));
  const goal = match.game.goals[0];
  me.x = goal.x;
  me.z = goal.z;
  browser.frame((now += 1));
  assert.ok(changes > before, "entering a safe goal updates Kick in that frame");
});

test("a finished round waits for the last tumble, then stops once", (t) => {
  const { browser, match, log } = mount(t);
  for (const now of [0, 1]) browser.frame(now);
  match.running = true;
  match.game.winner = 3;
  let now = 100;
  for (let i = 0; i < 80; i++) browser.frame((now += 1000 / 60));
  assert.ok(!log.includes("finish"));
  for (let i = 0; i < 40; i++) browser.frame((now += 1000 / 60));
  assert.equal(log.filter((entry) => entry === "finish").length, 1);
  assert.equal(match.running, false);
});

test("the next round keeps the cup and clears the round's state", () => {
  const match = createMatch(5, "hard");
  match.fast = true;
  match.message = "old";
  match.game.players[0].score = 4;
  match.nextRound();
  assert.equal(match.game.round, 2);
  assert.equal(match.game.difficulty, "hard");
  assert.equal(match.game.players[0].team, 5);
  assert.equal(match.game.players[0].score, 4);
  assert.deepEqual([match.fast, match.message], [false, ""]);
});

test("feedback plays the player's events and hides rivals' until spectating", () => {
  const match = createMatch(0, "easy");
  const heard: string[] = [];
  const feedback = createFeedback(match, (kind) => void heard.push(kind));
  const event = (change: Partial<GameEvent>): GameEvent => ({
    kind: "pickup",
    x: 0,
    z: 0,
    player: 0,
    text: "",
    ...change,
  });
  const at = (now: number, ...events: GameEvent[]) => {
    match.game.events = events;
    feedback(now);
  };
  at(0, event({ text: "+2 energy!" }), event({ player: 4 }));
  assert.deepEqual(heard, ["pickup"]);
  at(2100);
  assert.equal(match.message, "+2 energy!");
  at(2300);
  assert.equal(match.message, "");
  const rivalOut = event({ kind: "out", player: 4, source: 5, text: "Out" });
  at(3000, rivalOut);
  assert.equal(match.message, "");
  at(3000, { ...rivalOut, source: 0 });
  assert.equal(heard.at(-1), "hit");
  match.game.players[0].alive = false;
  at(9000, rivalOut);
  assert.equal(match.message, "Out");
  at(9000, event({ kind: "win", player: 5 }));
  assert.equal(heard.at(-1), "out", "the win waits for the results screen");
});

/** A quiet field: the player stands alone and the rivals never act. */
function calmMatch() {
  const match = createMatch(0, "easy");
  const { players, goals } = match.game;
  goals.forEach((goal, i) => Object.assign(goal, { x: -70, z: i * 20 }));
  players.forEach((p, i) => {
    p.armor = 60;
    if (i) Object.assign(p, { freeze: 60, x: 60, z: -60 + i * 6 });
  });
  const me = players[0];
  const ball = match.game.balls[me.ball!];
  const drop = () => {
    me.ball = null;
    Object.assign(ball, { holder: null, x: 40, z: 40, vx: 0, vz: 0 });
  };
  const give = () => {
    me.ball = match.game.balls.indexOf(ball);
    ball.holder = 0;
  };
  return { match, me, drop, give };
}
const run = (match: ReturnType<typeof createMatch>, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 0.02) advance(match, 0.02, null);
};

test("a kick just before the ball arrives still fires, a long Chase never does", () => {
  for (const [wait, fires] of [
    [0.1, true],
    [0.3, false],
  ] as const) {
    const { match, me, drop, give } = calmMatch();
    drop();
    match.input.pressKick(1); // The same button chases and stays held.
    run(match, wait);
    give();
    run(match, 0.04);
    assert.equal(me.ball === null, fires, `${wait}s before the ball`);
  }
});

test("a knockout or a safe goal clears an early kick", () => {
  for (const block of ["out", "goal"] as const) {
    const { match, me, drop } = calmMatch();
    drop();
    match.input.pressKick(1);
    if (block === "out") me.alive = false;
    else Object.assign(match.game.goals[0], { x: me.x, z: me.z });
    run(match, 0.02);
    assert.equal(match.input.read(null, true).kick, false, block);
  }
});

test("the loading picture stays until the scene is prepared", async (t) => {
  let done!: () => void;
  const prepare = () => new Promise<void>((resolve) => (done = resolve));
  const { browser, log } = mount(t, { prepare });
  for (const now of [0, 1]) browser.frame(now);
  assert.deepEqual(log, ["open"]);
  done();
  await Promise.resolve();
  await Promise.resolve();
  browser.frame(16);
  assert.deepEqual(log, ["open", "ready"]);

  const failed = mount(t, { prepare: () => Promise.reject(new Error("GPU")) });
  for (const now of [0, 1]) failed.browser.frame(now);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(failed.log, ["open", "error open"]);
});

test("tempo slows the match but not the picture", (t) => {
  const { browser, match, draws } = mount(t, { tempo: () => 0.25 });
  for (const now of [0, 1, 2]) browser.frame(now);
  match.running = true;
  browser.frame(42);
  assert.ok(Math.abs(match.game.time - 0.01) < 1e-9, `${match.game.time}`);
  assert.equal(draws.at(-1), 0.04);
});

test("the ceremony runs behind the results until the next round", (t) => {
  const shows: boolean[] = [];
  const { browser, match, draws, log } = mount(t, {
    celebrate: (_game, _dt, { cup }) => void shows.push(cup),
  });
  for (const now of [0, 1]) browser.frame(now);
  match.running = true;
  match.game.winner = 3;
  let now = 100;
  while (!log.includes("finish")) browser.frame((now += 40));
  const drawn = draws.length;
  for (let i = 0; i < 5; i++) browser.frame((now += 40));
  assert.deepEqual([...new Set(shows)], [false]);
  assert.ok(shows.length >= 5);
  assert.equal(draws.length, drawn);
  match.nextRound();
  match.running = true;
  browser.frame((now += 40));
  assert.equal(draws.length, drawn + 1);
});

test("a replay keeps the hidden skill, and a lost cup makes the next one gentler", () => {
  const match = createMatch(0, "easy");
  const before = match.game.skill;
  const { game } = match;
  // Everybody else outlasts the child, who is out at once.
  game.players[0].alive = false;
  game.players[0].place = 16;
  game.winner = 1;
  match.newCup();
  assert.equal(match.game.round, 1);
  assert.equal(match.game.difficulty, "easy");
  assert.ok(match.game.skill < before);
});

test("the cause stays on after the camera moves on, and a tap ends it", (t) => {
  const { browser, match } = mount(t);
  for (const now of [0, 1]) browser.frame(now);
  match.running = true;
  const { game } = match;
  game.goals.forEach((goal, i) => Object.assign(goal, { x: -90, z: i * 30 }));
  game.players.forEach((p) => Object.assign(p, { armor: 99, freeze: 99 }));
  let now = 100;
  const play = (seconds: number) => {
    for (let i = 0; i < seconds * 25; i++) browser.frame((now += 40));
  };
  play(0.2);
  assert.equal(match.showCause, false);
  game.players[0].alive = false;
  play(1);
  assert.deepEqual([match.showCause, game.watch], [true, 0]);
  play(1);
  assert.equal(match.showCause, true);
  assert.notEqual(game.watch, 0, "the camera did not wait for the pictures");
  play(1.5);
  assert.equal(match.showCause, false);
  for (const tap of ["toggleFast", "watchNext"] as const) {
    match.fast = false;
    match.showCause = true;
    match[tap]();
    assert.equal(match.showCause, false, tap);
    play(0.2);
    assert.equal(match.showCause, false, "and it does not come back");
  }
});

test("the first long recovery shows one retap hint until a fresh kick", () => {
  const { match, me, drop, give } = calmMatch();
  match.coach.did("move");
  me.energy = 20;
  run(match, 6.2);
  assert.equal(match.coach.hint, "power");
  drop();
  match.input.pressKick(1);
  run(match, 0.6);
  give();
  run(match, 0.04);
  assert.equal(match.coach.hint, "retap");
  assert.notEqual(me.ball, null);
  assert.equal(match.game.events.filter((event) => event.kind === "kick").length, 0);
  match.input.releasePointer(1);
  run(match, 0.02);
  assert.equal(match.coach.hint, "retap");
  match.input.pressKick(2);
  run(match, 0.2);
  assert.equal(match.game.events.filter((event) => event.kind === "kick").length, 1);
  assert.equal(match.coach.hint, "power");

  drop();
  run(match, 0.6);
  give();
  run(match, 0.04);
  assert.equal(match.coach.hint, "power");
});

test("the held recovery shows lift, then just tap until an immediate or delayed kick", () => {
  for (const delay of [0, 4]) {
    const { match, me, drop, give } = calmMatch();
    const { coach, input } = match;
    const cue = () => coachCue(coach.hint, input.held());
    drop();
    input.pressKick(1);
    run(match, 0.6);
    give();
    run(match, 0.04);
    assert.equal(cue(), "retap");
    input.releasePointer(1);
    assert.equal(cue(), "kick");
    if (delay) {
      run(match, delay);
      assert.equal(cue(), "kick");
      // A held press that cannot kick keeps the lesson available.
      me.freeze = 1;
      input.pressKick(2);
      run(match, 0.04);
      assert.equal(cue(), "retap");
      input.releasePointer(2);
      assert.equal(cue(), "kick");
      me.freeze = 0;
    }
    input.pressKick(3);
    run(match, 0.02);
    assert.notEqual(cue(), "retap");
    assert.equal(me.ball, null);
  }
});

test("Lightning picks survive graphics recovery and charge once for the living targets", (t) => {
  const { browser, match, canvas, loop } = mount(t);
  for (const now of [0, 1, 16]) browser.frame(now);
  const { game } = match;
  const me = game.players[0];
  me.energy = 15;
  game.goals.length = 0;
  match.toggleLightningTarget(1);
  match.toggleLightningTarget(2);
  canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  browser.frame(32);
  canvas.dispatchEvent(new Event("webglcontextrestored"));
  browser.frame(48);
  assert.deepEqual(match.lightningTargets(), [1, 2]);
  game.players[1].alive = false;
  assert.deepEqual(match.lightningTargets(), [2]);
  assert.equal(match.zap(), true);
  assert.equal(match.zap(), false);
  assert.equal(me.energy, 10, "6 spent and 1 earned for the knockout");
  const strikes = game.events.filter((event) => event.power === "lightning");
  assert.deepEqual(strikes.map((event) => event.targets?.map(({ id }) => id)), [[2]]);
  match.toggleLightningTarget(3);
  match.clearLightningTargets();
  assert.deepEqual(match.lightningTargets(), []);
  loop.dispose();
});

test("the knockout picture receives the shot that actually hit", () => {
  for (const power of [null, "thunder", "triple", "boomerang", "laser", "mini"] as const) {
    const { match, me } = calmMatch();
    const { game } = match;
    const rival = game.players[1];
    Object.assign(rival, { x: 0, z: 0, freeze: 0, armed: power });
    Object.assign(me, { x: 0, z: 3, armor: 0 });
    if (power === "laser") {
      game.beams.push({ source: 1, target: 0, remaining: 0.01, duration: 0.55 });
      handPowers(game, 0.02);
    } else if (power === "mini") {
      game.minis.push({ source: 1, remaining: 1, x: 0, z: 2, vx: 0, vz: 20 });
      handPowers(game, 0.05);
    } else {
      kick(game, rival, { x: 0, z: 1 });
      balls(game, 0.08);
    }
    for (const event of game.events) match.tally.add(event, game);
    assert.equal(match.tally.out?.by, rival.id, String(power));
    assert.equal(match.tally.out?.cause, "ball");
    assert.equal(match.tally.out?.power, power ?? undefined);
  }
});

test("lost graphics stop the clock and clear input until a fresh picture is drawn", (t) => {
  const { browser, match, log, draws, canvas, loop } = mount(t);
  for (const now of [0, 1, 16]) browser.frame(now);
  match.running = true;
  browser.frame(32);
  match.input.pressKick(1);
  match.input.pressPad(2, { x: 0, z: -1 });
  const lose = () => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  const restore = () => canvas.dispatchEvent(new Event("webglcontextrestored"));
  const before = match.game.time;
  const drawn = draws.length;
  assert.equal(lose(), false, "loss must allow browser restoration");
  assert.equal(match.input.held(), false);
  assert.equal(match.input.steering(), false);
  assert.equal(match.input.kickQueued(), false);
  browser.frame(1032);
  assert.equal(match.game.time, before);
  assert.equal(draws.length, drawn);
  restore();
  browser.frame(1048);
  assert.equal(match.game.time, before);
  assert.equal(draws.at(-1), 0);
  assert.equal(log.at(-1), "graphics ready");
  browser.frame(1064);
  assert.ok(match.game.time > before);

  match.running = false;
  lose();
  const paused = match.game.time;
  browser.frame(5064);
  assert.equal(log.at(-1), "graphics failed", "a permanent loss offers recovery");
  restore();
  browser.frame(5096);
  browser.frame(5112);
  assert.equal(match.game.time, paused, "restoration respects an explicit pause");
  assert.equal(log.at(-1), "graphics ready");
  loop.dispose();
  assert.equal(browser.waiting(), 0);
});

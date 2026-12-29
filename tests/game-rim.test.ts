import assert from "node:assert/strict";
import test from "node:test";
import { createGame, LASER_RADIUS, step, type Difficulty, type Game } from "../src/game.ts";
import { aircraft } from "../src/game/aircraft.ts";
import { predictRim, trackRim } from "../src/game/rim.ts";
import { bot } from "../src/game/rivals.ts";
import { ringRadius } from "../src/game/ring.ts";
import { state } from "../src/game/state.ts";
import { dangerNear } from "../src/loop/danger.ts";

const dt = 1 / 90;
const idle = { x: 0, z: 0, kick: false, chase: false };
const forward = { ...idle, z: -1 };
const levels: Difficulty[] = ["easy", "medium", "hard"];

function pitch(level: Difficulty) {
  const g = createGame(1, undefined, 0, level);
  g.goal = null;
  g.goals = [];
  g.pickups = [];
  g.time = 34;
  g.radius = ringRadius(g);
  for (const p of g.players.slice(2)) p.alive = false;
  Object.assign(g.players[1], { x: -65, z: 0, freeze: 100 });
  Object.assign(state(g), { nextFlight: Infinity, nextCar: Infinity, nextGift: Infinity, nextCrate: Infinity });
  return g;
}

function overhead(g: Game, player = 0) {
  const p = g.players[player];
  g.flights.push({ x: p.x, z: p.z, y: 11, dx: 0, dz: 0 });
}

function lock(level: Difficulty, running: boolean) {
  const g = pitch(level);
  const p = g.players[0];
  g.yaw = 0;
  Object.assign(p, { x: g.radius - 0.85, z: 0 });
  const input = running ? forward : idle;
  for (let i = 0; i < 100; i++) step(g, input, dt);
  overhead(g);
  for (let i = 0; i < 180; i++) {
    step(g, input, dt);
    const shot = g.shots.find(s => s.kind === "laser");
    if (shot) return { g, p, shot };
  }
  assert.fail("plane did not lock");
}

test("a plane leads an unattended rim run at every level with the existing warning clock", () => {
  for (const level of levels) {
    const { g, p, shot } = lock(level, true);
    assert.ok(Math.hypot(p.x - shot.tx, p.z - shot.tz) > LASER_RADIUS + 6, level);
    assert.equal(shot.duration, 3.2);
    assert.ok(shot.remaining >= 3.2 - dt - 1e-9);
    assert.deepEqual(dangerNear(g), { kind: "laser" });
    const aside = { ...shot, tx: -shot.tx, tz: -shot.tz };
    g.shots = g.shots.map(s => s === shot ? aside : s);
    assert.equal(dangerNear(g), null);
    g.shots = g.shots.map(s => s === aside ? shot : s);
    const fixed = [shot.tx, shot.tz];
    const cue = g.time;
    while (p.alive && g.time - cue < 3.2) step(g, forward, dt);
    assert.equal(p.outBy, "plane", level);
    assert.ok(g.time - cue >= 2.75 - dt - 1e-9, level);
    assert.deepEqual([shot.tx, shot.tz], fixed);
  }
});

test("turning inward after 1.1 s escapes, and an idle player gets a lock at their feet", () => {
  const { g, p, shot } = lock("easy", true);
  const cue = g.time;
  while (g.time - cue < 1.1 - 1e-9) step(g, forward, dt);
  const inward = Math.sign(Math.atan2(-p.x, p.z) - g.yaw);
  for (let i = 0; i < 81; i++) step(g, { ...idle, x: inward }, dt);
  while (g.time - cue < 3.2) step(g, forward, dt);
  assert.equal(p.alive, true);
  assert.ok(Math.hypot(p.x - shot.tx, p.z - shot.tz) > LASER_RADIUS);

  const still = lock("easy", false);
  assert.equal(still.shot.tx, still.p.x);
  assert.equal(still.shot.tz, still.p.z);
});

function sampleArc(g: Game, player: number) {
  const p = g.players[player];
  const radius = g.radius - 1;
  for (let i = 0; i <= 225; i++) {
    const angle = 6 * i * dt / radius;
    Object.assign(p, { x: radius * Math.cos(angle), z: radius * Math.sin(angle), freeze: 0 });
    trackRim(g, dt);
  }
  return p;
}

test("a rival gets the same prediction, and a reset discards the old rim run", () => {
  const g = pitch("easy");
  const rival = sampleArc(g, 1);
  const point = predictRim(g, rival, 2.75);
  assert.ok(point);
  overhead(g, 1);
  aircraft(g, 1.8);
  const shot = g.shots.find(s => s.kind === "laser");
  assert.deepEqual({ x: shot?.tx, z: shot?.tz }, point);
  assert.equal(dangerNear(g), null, "the child is away from the rival's path");

  const next = createGame(2, g);
  next.players[1] = rival;
  assert.equal(predictRim(next, rival, 2.75), undefined);
  rival.freeze = 1;
  trackRim(g, dt);
  rival.freeze = 0;
  assert.equal(predictRim(g, rival, 2.75), undefined);
  sampleArc(g, 1);
  rival.x -= 50;
  assert.equal(predictRim(g, rival, 2.75), undefined, "a warp is seen before the next tick");
  trackRim(g, dt);
  assert.equal(predictRim(g, rival, 2.75), undefined);
  sampleArc(g, 1);
  rival.alive = false;
  trackRim(g, dt);
  rival.alive = true;
  assert.equal(predictRim(g, rival, 2.75), undefined);
});


test("rivals give the same room before a visible swing at every level", () => {
  for (const level of levels) {
    for (const distance of [11, 12.1]) {
      const g = pitch(level);
      const [player, rival] = g.players;
      Object.assign(player, { x: 0, z: 0 });
      Object.assign(rival, { x: distance, z: 0, freeze: 0 });
      g.yaw = Math.PI / 2;
      const s = state(g);
      s.think[rival.id] = 0;
      s.observe[rival.id] = 0;
      bot(g, rival, dt);
      if (distance < 12) {
        assert.ok(rival.x > distance, level);
        assert.equal(rival.windup, 0, level);
      } else {
        assert.equal(rival.windup, 0.5, level);
      }
    }
  }
});

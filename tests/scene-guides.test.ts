import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { chaseRoute, createGame, freeBall, LASER_RADIUS, step, type Ball, type Game } from "../src/game.ts";
import type { Frame } from "../src/scene/frame.ts";
import { guidesView } from "../src/scene/guides.ts";
import { moodFor } from "../src/scene/mood.ts";
import { STEPS } from "../src/scene/quality.ts";
import { ballTrail } from "../src/scene/trail.ts";
import { stage } from "./scene-stage.ts";

const TICK = 1 / 90;
const loose = (x: number, z: number): Ball => ({ x, z, vx: 0, vz: 0, owner: null, holder: null, hot: false, giant: false });
const trap = (x: number, z: number) => ({ x, z, kind: "trap" as const, arm: 0, life: 99 });
const laser = (x: number, z: number, remaining = 3) => ({ x, z, y: 11, tx: x, tz: z, kind: "laser" as const, remaining, duration: 3.2 });
/** An empty pitch: the child at (0, 20) looks up the field, and one ball lies there. */
function pitch(ball: Ball): Game {
  const g = createGame(1);
  g.players.slice(1).forEach((p, i) => Object.assign(p, { x: 60 + i * 2, z: -60, freeze: 999, ball: null }));
  Object.assign(g.players[0]!, { x: 0, z: 20, ball: null });
  Object.assign(g, { yaw: 0, balls: [ball], pickups: [], cars: [], goal: null, goals: [] });
  return g;
}
const memory = () => ({ side: new WeakMap<object, number>(), exit: null });
const route = (g: Game) => chaseRoute(g, g.players[0]!, freeBall(g, g.players[0]!)!, memory());
/** Distance from a point to a line of corners. */
function off(way: { x: number; z: number }[], x: number, z: number) {
  let best = Infinity;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!,
      b = way[i]!,
      dx = b.x - a.x,
      dz = b.z - a.z,
      k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(a.x + dx * k - x, a.z + dz * k - z));
  }
  return best;
}
const dangers: [string, (g: Game) => void][] = [
  ["a trap", (g) => g.pickups.push(trap(0.2, 11))],
  ["a row of traps", (g) => g.pickups.push(trap(-1.5, 11), trap(0, 11), trap(1.4, 11))],
  ["two traps, one after the other", (g) => g.pickups.push(trap(0.3, 13), trap(-0.8, 6))],
  ["a red circle", (g) => void g.shots.push(laser(0.5, 10, 30))],
  ["a safe goal", (g) => void (g.goals = [(g.goal = { x: 0.6, z: 9, remaining: 0 })])],
];

test("without danger the way to the ball is one straight line", () => {
  assert.equal(route(pitch(loose(3, 0))).length, 2);
});

test("the drawn way keeps clear of every danger, and Chase runs along it", () => {
  for (const [name, add] of dangers) {
    const g = pitch(loose(0, 0)),
      p = g.players[0]!;
    add(g);
    const way = route(g);
    assert.ok(way.length > 3, name);
    assert.deepEqual(way.at(-1), { x: 0, z: 0 }, name);
    for (const t of g.pickups) assert.ok(off(way, t.x, t.z) > 1.4, `${name}: ${off(way, t.x, t.z)}`);
    for (const s of g.shots) assert.ok(off(way, s.tx, s.tz) > LASER_RADIUS + 0.3, name);
    let far = 0;
    for (let t = 0; t < 7 && p.ball === null && p.alive; t += TICK) {
      step(g, { x: 0, z: 0, kick: false, chase: true }, TICK);
      far = Math.max(far, off(way, p.x, p.z));
    }
    assert.equal(p.ball, 0, name);
    assert.ok(far < 0.9, `${name}: Chase runs ${far.toFixed(2)} beside the line`);
  }
});

test("the way leads out of a red circle, and stops before one that covers the ball", () => {
  const inside = pitch(loose(0, 0));
  inside.shots.push(laser(0.4, 18.5));
  const out = route(inside);
  assert.ok(Math.hypot(out[1]!.x - 0.4, out[1]!.z - 18.5) > LASER_RADIUS + 0.4, "out in one straight run");
  const covered = pitch(loose(0, 6));
  covered.shots.push(laser(0, 6));
  const end = route(covered).at(-1)!;
  assert.ok(Math.hypot(end.x, end.z - 6) > LASER_RADIUS);
});

test("asking for the way changes nothing in the match", () => {
  const play = (ask: boolean) => {
    const old = Math.random;
    let s = 7;
    Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    try {
      const g = createGame(1),
        p = g.players[0]!,
        kept = memory();
      for (let i = 0; i < 90 * 25; i++) {
        step(g, { x: Math.sin(i / 200) * 0.4, z: -1, kick: i % 50 === 0, chase: i % 400 < 200 }, TICK);
        const ball = p.alive && p.ball === null ? freeBall(g, p) : undefined;
        if (ask && ball) chaseRoute(g, p, ball, kept);
      }
      return JSON.stringify([g.players, g.balls, g.cars, g.pickups, g.yaw]);
    } finally {
      Math.random = old;
    }
  };
  assert.equal(play(true), play(false));
});

test("the line does not tremble while the child runs, and it sweeps to a new way", () => {
  const g = pitch(loose(0, -6)),
    p = g.players[0]!,
    trail = ballTrail();
  g.pickups.push(trap(0, 8));
  const look = () => {
    trail.update(g, p, g.balls[0]!, 1 / 60);
    const at = trail.at(5);
    return Math.atan2(at.x - p.x, p.z - at.z);
  };
  // A child who runs straight at the trap and sways a little.
  let last = look();
  const side = Math.sign(last);
  for (let i = 0; i < 90; i++) {
    p.z -= 5.78 / 60;
    p.x = Math.sin(i / 9) * 0.1;
    const now = look();
    if (p.z > 9.8) {
      assert.ok(Math.abs(now - last) < 0.06, `${(now - last).toFixed(3)} at frame ${i}`);
      assert.equal(Math.sign(now), side, "it stays on one side");
    }
    last = now;
  }
  // A new trap: the line needs some frames.
  Object.assign(p, { x: 0, z: 20 });
  g.pickups.length = 0;
  for (let i = 0; i < 60; i++) last = look();
  g.pickups.push(trap(0, 14));
  const first = Math.abs(look() - last);
  for (let i = 0; i < 40; i++) look();
  assert.ok(first > 0 && first < Math.abs(look() - last) * 0.3);
});

/** The guides of one frame. */
function drawn(set: (g: Game) => void) {
  const s = stage(),
    { game, scene, view, players, particles } = s,
    hero = game.players[0]!,
    guides = guidesView(scene);
  Object.assign(game, { pickups: [], cars: [], crates: [], yaw: 0 });
  Object.assign(hero, { x: 0, z: 20, dx: 0, dz: -1 });
  hero.ball ??= 0;
  game.players.slice(1).forEach((p, i) => Object.assign(p, { x: i * 3 - 24, z: -50 }));
  set(game);
  view.update(game, hero, 1 / 60, false, 1280, 800);
  const frame = { game, dt: 1 / 60, elapsed: 1, reduce: true, hero, camera: view.camera, frustum: view.frustum, width: 1280, height: 800, detail: STEPS[0]!, mood: moodFor(0), show: null } as Frame;
  players.draw(frame);
  guides.draw(frame);
  particles.draw(frame);
  const mesh = scene.getObjectByName("cards") as T.InstancedMesh,
    value = mesh.geometry.getAttribute("instanceValue");
  const red = new T.Color("#ff3426"),
    pale = new T.Color("#ff6a5a"),
    color = new T.Color();
  return Array.from({ length: mesh.count }, (_, i) => {
    const e = mesh.instanceMatrix.array,
      o = i * 16;
    color.fromArray(mesh.instanceColor!.array, i * 3);
    return {
      x: e[o + 12]!,
      z: e[o + 14]!,
      long: Math.hypot(e[o + 8]!, e[o + 10]!),
      flat: value.getX(i) < 64,
      red: [red, pale].some((c) => Math.abs(c.r - color.r) + Math.abs(c.g - color.g) + Math.abs(c.b - color.b) < 0.001),
    };
  });
}
const swing = (g: Game, i: number, x: number, z: number, armed: "triple" | null = null) => {
  const l = Math.hypot(x, z - 20);
  Object.assign(g.players[i]!, { x, z, armed, windup: 0.2, windupDir: { x: -x / l, z: (20 - z) / l } });
};

test("red lanes lie flat and leave the boots of the player free", () => {
  const cards = drawn((g) => {
    swing(g, 1, -6, 9);
    swing(g, 2, 5, 10, "triple");
  }).filter((c) => c.red);
  assert.ok(cards.length > 6);
  for (const c of cards) {
    assert.ok(c.flat);
    if (Math.abs(c.long - 1.7) < 0.01) assert.ok(Math.hypot(c.x, c.z - 20) >= 1.5, "an arrow under the player");
  }
});

test("the arrows of a triple kick never lie on each other", () => {
  const arrows = drawn((g) => swing(g, 1, 1, 12, "triple")).filter((c) => c.red && Math.abs(c.long - 1.7) < 0.01);
  assert.ok(arrows.length >= 5);
  for (const a of arrows) for (const b of arrows) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.4);
});

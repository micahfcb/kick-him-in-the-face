import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  step,
  usePower,
  usePowerFor,
  powerBlock,
  playerScale,
  MINI_LIFETIME,
} from "../src/game.ts";
import type { Game } from "../src/game.ts";
const idle = { x: 0, z: 0, kick: false, chase: false };
function setup() {
  const g = createGame();
  g.pickups = [];
  g.goal = null;
  g.goals = [];
  for (const p of g.players)
    Object.assign(p, { x: 60, z: -30, freeze: 100, ball: null, energy: 20 });
  Object.assign(g.players[0], { x: 0, z: 0, freeze: 0 });
  Object.assign(g.players[1], { x: 0, z: -10 });
  g.balls = [];
  return g;
}
function advance(g: Game, seconds: number) {
  for (let t = 0; t < seconds; t += 0.01) step(g, idle, 0.01);
}
test("new sizes last eight seconds, replace each other and reset next round", () => {
  const g = setup(),
    p = g.players[0];
  assert.equal(usePower(g, "grow"), true);
  assert.equal(playerScale(p), 1.65);
  assert.equal(p.grow, 8);
  assert.equal(usePower(g, "grow"), false);
  assert.equal(usePower(g, "shrink"), true);
  assert.equal(p.grow, 0);
  assert.equal(playerScale(p), 0.65);
  advance(g, 8.02);
  assert.equal(playerScale(p), 1);
  usePower(g, "grow");
  const next = createGame(2, g);
  assert.equal(next.players[0].grow, 0);
  assert.equal(next.players[0].shrink, 0);
  assert.deepEqual(next.beams, []);
  assert.deepEqual(next.minis, []);
});
test("Tiny runs faster and has a smaller projectile target", () => {
  const normal = setup(),
    tiny = setup();
  usePower(tiny, "shrink");
  for (let i = 0; i < 60; i++) {
    step(normal, { ...idle, z: -1 }, 1 / 60);
    step(tiny, { ...idle, z: -1 }, 1 / 60);
  }
  assert.ok(-tiny.players[0].z > -normal.players[0].z * 1.2);
  for (const g of [normal, tiny]) {
    Object.assign(g.players[0], { x: 0, z: 0 });
    g.minis.push({ source: 1, x: 0.75, z: -1, vx: 0, vz: 18, remaining: 1 });
    step(g, idle, 0.1);
  }
  assert.equal(normal.players[0].alive, false);
  assert.equal(tiny.players[0].alive, true);
});
test("Giant absorbs one hit and collects gifts and loose balls farther away", () => {
  const g = setup(),
    p = g.players[0];
  usePower(g, "grow");
  g.minis.push({ source: 1, x: 0, z: -1, vx: 0, vz: 18, remaining: 1 });
  step(g, idle, 0.1);
  assert.equal(p.alive, true);
  assert.equal(p.grow, 0);
  advance(g, 1.3);
  g.minis.push({ source: 1, x: 0, z: -1, vx: 0, vz: 18, remaining: 1 });
  step(g, idle, 0.1);
  assert.equal(p.alive, false);
  const collect = setup();
  usePower(collect, "grow");
  collect.pickups.push({ x: 2.4, z: 0, kind: "gift" });
  collect.balls.push({
    x: 2,
    z: 0,
    vx: 0,
    vz: 0,
    owner: null,
    holder: null,
    hot: false,
    giant: false,
  });
  step(collect, idle, 0.01);
  assert.equal(collect.players[0].energy, 18);
  assert.equal(collect.players[0].ball, 0);
});
test("laser launches without a ball, locks nearest rival and rewards only on hit", () => {
  const g = setup(),
    p = g.players[0];
  Object.assign(g.players[2], { x: 4, z: 0 });
  assert.equal(usePower(g, "laser"), true);
  assert.equal(p.energy, 16);
  assert.equal(p.score, 0);
  assert.equal(g.beams[0].target, 2);
  assert.equal(g.yaw, Math.PI / 2);
  assert.equal(g.events.at(-1)?.power, "laser");
  assert.ok(powerBlock(g, "mini"));
  advance(g, 0.5);
  assert.equal(g.players[2].alive, true);
  advance(g, 0.07);
  assert.equal(g.players[2].alive, false);
  assert.equal(p.energy, 17);
  assert.equal(p.score, 1);
  assert.deepEqual(g.beams, []);
  assert.deepEqual(g.balls, []);
});
test("laser rejects distant targets and attacks from goals without spending", () => {
  const g = setup(),
    p = g.players[0];
  g.players[1].z = -33;
  assert.equal(usePower(g, "laser"), false);
  assert.equal(p.energy, 20);
  g.players[1].z = -10;
  g.goal = { x: 0, z: 0, remaining: 0 };
  g.goals = [g.goal];
  assert.equal(usePower(g, "laser"), false);
  assert.equal(usePower(g, "mini"), false);
  assert.equal(p.energy, 20);
});
test("laser cancels when its source or target enters a goal or leaves range", () => {
  for (const mode of ["source", "target", "range"]) {
    const g = setup();
    usePower(g, "laser");
    if (mode === "range") g.players[1].z = -33;
    else {
      const p = g.players[mode === "source" ? 0 : 1];
      g.goal = { x: p.x, z: p.z, remaining: 0 };
      g.goals = [g.goal];
    }
    advance(g, 0.6);
    assert.equal(g.players[1].alive, true);
    assert.equal(g.beams.length, 0);
  }
});
test("hand attacks respect shield, armor and Giant without removing victim points", () => {
  for (const defense of ["shield", "armor", "grow"] as const) {
    const g = setup(),
      target = g.players[1];
    target.score = 8;
    if (defense === "shield") target.shield = true;
    else target[defense] = 8;
    usePower(g, "laser");
    advance(g, 0.6);
    assert.equal(target.alive, true);
    assert.equal(target.score, 8);
    assert.equal(target.energy, 20);
    assert.equal(g.players[0].score, 0);
    if (defense === "shield") assert.equal(target.shield, false);
    if (defense === "grow") assert.equal(target.grow, 0);
  }
});
test("mini is a five projectile fan that leaves held balls alone and expires", () => {
  const g = setup();
  g.players[0].ball = 0;
  g.balls.push({
    x: 0,
    z: -0.9,
    vx: 0,
    vz: 0,
    owner: 0,
    holder: 0,
    hot: false,
    giant: false,
  });
  assert.equal(usePower(g, "mini"), true);
  assert.equal(g.minis.length, 5);
  assert.equal(new Set(g.minis.map((m) => m.vx)).size, 5);
  assert.ok(g.minis.every((m) => m.remaining === MINI_LIFETIME));
  assert.equal(g.players[0].ball, 0);
  assert.equal(g.players[0].energy, 17);
  assert.ok(powerBlock(g, "laser"));
  advance(g, 1.3);
  assert.equal(g.minis.length, 0);
  assert.equal(g.balls.length, 1);
  assert.equal(g.players[0].ball, 0);
});
test("one mini fan cannot wipe a cluster or strip a shield twice", () => {
  const g = setup();
  for (let i = 1; i <= 5; i++)
    Object.assign(g.players[i], { x: (i - 3) * 1.6, z: -8, shield: true });
  usePower(g, "mini");
  advance(g, 1.3);
  assert.ok(g.players.slice(1, 6).every((p) => p.alive));
  assert.ok(g.players.slice(1, 6).filter((p) => !p.shield).length <= 2);
  const bare = setup();
  for (let i = 1; i <= 5; i++)
    Object.assign(bare.players[i], { x: (i - 3) * 1.6, z: -8 });
  usePower(bare, "mini");
  advance(bare, 1.3);
  const outs = bare.players.slice(1, 6).filter((p) => !p.alive).length;
  assert.ok(outs >= 1 && outs <= 2);
  assert.equal(bare.players[0].score, outs);
});
test("a blocked laser costs nothing and skips to a clear target if available", () => {
  const g = setup();
  g.players[1].z = -16;
  g.goal = { x: 0, z: -8, remaining: 0 };
  g.goals = [g.goal];
  assert.equal(usePower(g, "laser"), false);
  assert.equal(g.players[0].energy, 20);
  Object.assign(g.players[2], { x: 18, z: 0 });
  assert.equal(usePower(g, "laser"), true);
  assert.equal(g.beams[0].target, 2);
  // A shelter can also move across the beam after firing.
  g.goal.x = 9;
  g.goal.z = 0;
  advance(g, 0.6);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[2].alive, true);
  assert.equal(g.beams.length, 0);
});

test("mini projectiles stop at safe goals", () => {
  const g = setup();
  g.players[1].z = -16;
  g.goal = { x: 0, z: -8, remaining: 0 };
  g.goals = [g.goal];
  usePower(g, "mini");
  advance(g, 1.3);
  assert.equal(g.players[1].alive, true);
});
test("rivals can buy size powers but cannot buy hand attacks", () => {
  const g = setup();
  assert.equal(usePowerFor(g, 1, "grow"), true);
  assert.equal(g.players[1].energy, 16);
  assert.equal(usePowerFor(g, 1, "shrink"), true);
  assert.equal(usePowerFor(g, 1, "laser"), false);
  assert.equal(usePowerFor(g, 1, "mini"), false);
});

test("the lightning event tells what happened to each chosen rival", () => {
  const strike = (first: object, second: object) => {
    const g = createGame(1);
    g.players[0].energy = 20;
    Object.assign(g.players[3], first);
    Object.assign(g.players[5], second);
    assert.ok(usePower(g, "lightning", [5, 3]));
    const e = g.events.find((v) => v.power === "lightning")!;
    assert.deepEqual(e.targets?.map((t) => t.id), [5, 3]);
    for (const t of e.targets!) assert.equal(g.players[t.id].alive, t.result !== "out");
    // A second strike right after a save meets the short protection.
    if (e.targets![1].result === "saved") {
      g.events = [];
      assert.ok(usePower(g, "lightning", [3]));
      assert.deepEqual(g.events.find((v) => v.power)!.targets, [{ id: 3, result: "blocked" }]);
    }
    return e.targets!.map((t) => t.result);
  };
  assert.deepEqual(strike({ shield: true }, {}), ["out", "saved"]);
  assert.deepEqual(strike({ grow: 5 }, { armor: 5 }), ["blocked", "saved"]);
  assert.deepEqual(strike({ shield: true, grow: 5 }, { armor: 5, shield: true }), ["blocked", "saved"]);
});

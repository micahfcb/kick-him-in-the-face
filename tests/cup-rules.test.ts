import test from "node:test";
import assert from "node:assert/strict";
import { createGame, placementBonus, step, usePower } from "../src/game.ts";

test("sixteen unique teams start with fair spacing and a nearby gift each", () => {
  const g = createGame();
  assert.equal(g.players.length, 16);
  assert.equal(new Set(g.players.map((p) => p.team)).size, 16);
  for (const p of g.players) {
    assert.ok(Math.hypot(p.x, p.z) <= 78.001);
    assert.ok(
      g.pickups.some(
        (item) =>
          item.kind === "gift" && Math.hypot(item.x - p.x, item.z - p.z) < 8.2,
      ),
    );
    for (const q of g.players) {
      if (p.id !== q.id) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 31.99);
    }
  }
});

test("every round resets energy and powers while preserving every team's cup points", () => {
  let previous = createGame();
  for (let round = 2; round <= 3; round++) {
    for (const p of previous.players)
      Object.assign(p, {
        score: p.id + round,
        energy: 9,
        shield: true,
        armor: 8,
        magnet: 7,
        ghost: 6,
        speed: 5,
        freeze: 4,
        armed: "thunder",
        place: p.id + 1,
        outBy: "car",
        lifted: true,
      });
    previous.ice = 7;
    previous.slow = 7;
    const next = createGame(round, previous);
    assert.equal(next.ice, 0);
    assert.equal(next.slow, 0);
    for (const p of next.players) {
      assert.equal(p.score, previous.players[p.id].score);
      assert.equal(p.roundStartScore, p.score);
      assert.equal(p.energy, 0);
      assert.equal(p.shield, false);
      assert.equal(p.armed, null);
      assert.equal(p.place, undefined);
      assert.equal(p.outBy, undefined);
      assert.equal(p.lifted, undefined);
      assert.ok(p.alive);
      assert.deepEqual(
        [p.armor, p.magnet, p.ghost, p.speed, p.freeze],
        [0, 0, 0, 0, 0],
      );
    }
    previous = next;
  }
});

test("placement rewards each finish exactly once and never grant energy", () => {
  const g = createGame();
  g.goal = null;
  g.goals = [];
  g.players[0].energy = 100;
  for (let id = 1; id < 16; id++) {
    const before = g.players[0].energy;
    assert.equal(usePower(g, "lightning", [id]), true);
    assert.equal(g.players[id].place, 17 - id);
    assert.equal(g.players[id].score, placementBonus(17 - id));
    assert.equal(g.players[id].energy, 0);
    assert.equal(g.players[0].energy, before - 6 + 1);
  }
  assert.equal(g.winner, 0);
  assert.equal(g.players[0].place, 1);
  assert.equal(g.players[0].score, 15 + 3);
  assert.equal(g.players[0].roundStartScore, 0);
  assert.deepEqual(
    g.players.map((p) => p.place).sort((a, b) => a! - b!),
    Array.from({ length: 16 }, (_, i) => i + 1),
  );
  assert.equal(
    g.players.reduce((sum, p) => sum + p.score, 0),
    15 + 6,
  );
  const points = g.players.map((p) => p.score);
  step(g, { x: 0, z: 0, kick: false, chase: false }, 0.25);
  assert.deepEqual(
    g.players.map((p) => p.score),
    points,
  );
  for (const place of [0, 4, 16, -1, NaN, 1.5])
    assert.equal(placementBonus(place), 0);
});

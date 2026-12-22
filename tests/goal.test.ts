import test from "node:test";
import assert from "node:assert/strict";
import { powers } from "../src/game.ts";
import { chooseGoal, goalProgress, costsTooMuch } from "../src/loop/goal.ts";
import { createMatch } from "../src/loop/match.ts";

const cost = (id: string) => powers.find((p) => p.id === id)!.cost;

test("every power that costs too much can become the goal", () => {
  const { game } = createMatch(0, "easy");
  const me = game.players[0];
  me.ball = null;
  assert.equal(costsTooMuch(game, "thunder"), true, "even without a ball");
  me.energy = cost("thunder") - 1;
  assert.equal(costsTooMuch(game, "thunder"), true);
  me.energy = cost("thunder");
  assert.equal(costsTooMuch(game, "thunder"), false, "now it needs no saving");
});

test("there is one goal, a second tap clears it, and the ring fills to full", () => {
  assert.equal(chooseGoal(null, "shield"), "shield");
  assert.equal(chooseGoal("shield", "thunder"), "thunder");
  assert.equal(chooseGoal("thunder", "thunder"), null);
  const price = cost("thunder");
  assert.deepEqual(goalProgress(0, "thunder"), { cost: price, fill: 0, ready: false });
  assert.equal(goalProgress(price / 2, "thunder").fill, 0.5);
  assert.deepEqual(goalProgress(price + 9, "thunder"), { cost: price, fill: 1, ready: true });
});

test("the goal lasts between rounds and ends when it is bought or the cup restarts", () => {
  const match = createMatch(0, "easy");
  match.toggleGoal("speed");
  match.nextRound();
  assert.equal(match.goal, "speed");
  match.game.players[0].energy = 20;
  match.buy("shield");
  assert.equal(match.goal, "speed");
  match.buy("speed");
  assert.equal(match.goal, null);
  match.toggleGoal("speed");
  match.newCup();
  assert.equal(match.goal, null);
  assert.equal(match.game.round, 1);
});

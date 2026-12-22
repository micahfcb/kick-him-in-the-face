import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/game.ts";
import { coachFacts, createCoach } from "../src/loop/coach.ts";
import type { CoachFacts } from "../src/loop/coach.ts";

const quiet: CoachFacts = {
  active: true,
  watching: false,
  hasBall: true,
  linedUp: false,
  looseBall: false,
  canBuy: false,
};
function lesson() {
  const coach = createCoach();
  return {
    coach,
    after(seconds: number, facts: Partial<CoachFacts> = {}) {
      for (let t = 0; t < seconds - 1e-9; t += 0.1)
        coach.update({ ...quiet, ...facts }, 0.1);
      return coach.hint;
    },
  };
}

test("each hint waits for its moment and leaves for good once done", () => {
  const { coach, after } = lesson();
  assert.equal(after(2.3), null);
  assert.equal(after(0.4), "move");
  coach.did("move");
  assert.equal(coach.hint, null);
  assert.equal(after(2.8, { linedUp: true }), null);
  assert.equal(after(0.4, { linedUp: true }), "kick");
  assert.equal(after(1), null, "nobody is lined up any more");
  coach.did("kick");
  const empty = { hasBall: false, looseBall: true };
  assert.equal(after(3.2, empty), "chase");
  coach.chasing(true, 0.3);
  assert.equal(coach.hint, "chase", "a short tap is not a chase");
  coach.chasing(true, 0.3);
  assert.equal(coach.hint, null);
  assert.equal(after(5.8, { canBuy: true }), null);
  assert.equal(after(0.4, { canBuy: true }), "power");
  coach.did("power");
  assert.equal(after(20, { ...empty, linedUp: true, canBuy: true }), null);
});

test("only one hint shows, and it stays while it is still true", () => {
  const { coach, after } = lesson();
  coach.did("move");
  assert.equal(after(6.2, { canBuy: true }), "power");
  assert.equal(after(4, { canBuy: true, linedUp: true }), "power");
  coach.did("power");
  assert.equal(after(0.1, { linedUp: true }), "kick");
  assert.equal(after(1, { active: false }), null);
});

test("fast forward is offered once after a knockout, for a few seconds", () => {
  const { after } = lesson();
  const watching = { active: false, watching: true };
  assert.equal(after(0.5, watching), null);
  assert.equal(after(0.4, watching), "watch");
  assert.equal(after(7, watching), null);
  after(5);
  assert.notEqual(after(2, watching), "watch");
});

test("the facts come from the rules: range, line, safe goals and prices", () => {
  const g = createGame(1);
  const me = g.players[0];
  g.goals.forEach((goal, i) => Object.assign(goal, { x: -70, z: i * 20 }));
  g.players.slice(1).forEach((p) => Object.assign(p, { x: 200, z: 200 }));
  assert.equal(coachFacts(g).linedUp, false);
  Object.assign(g.players[3], { x: me.x, z: me.z - 8 });
  assert.equal(coachFacts(g).linedUp, true);
  assert.equal(coachFacts(g).canBuy, false);
  me.energy = 20;
  assert.equal(coachFacts(g).canBuy, true);
  Object.assign(g.goals[0], { x: me.x, z: me.z });
  assert.equal(coachFacts(g).active, false);
  me.alive = false;
  assert.equal(coachFacts(g).watching, false, "the tumble is still on screen");
  g.watch = 3;
  assert.equal(coachFacts(g).watching, true);
});

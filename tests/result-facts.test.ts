import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/game.ts";
import type { GameEvent } from "../src/game.ts";
import { createTally } from "../src/loop/tally.ts";
import { cupRace, honors, resultLine, roundPraise } from "../src/ui/resultFacts.ts";

const out = (player: number, source?: number): GameEvent => ({
  kind: "out", x: 0, z: 0, player, source, text: "",
});

test("the tally counts knockouts, wrecks and how the player went out", () => {
  const g = createGame(1);
  const tally = createTally();
  tally.add(out(4, 0), g);
  tally.add(out(5, 2), g);
  tally.add(out(6), g);
  tally.add({ ...out(0, 0), kind: "wreck" }, g);
  assert.deepEqual([tally.knockouts, tally.wrecks, tally.cup.get(2)], [1, 1, 1]);
  assert.equal(tally.out, null);
  g.players[0].outBy = "ball";
  g.cause = "Lima hit you with a kicked ball";
  tally.add(out(0, 3), g);
  assert.deepEqual(tally.out, { by: 3, cause: "ball" });
  tally.startRound();
  g.players[0].outBy = "trap";
  tally.add(out(0), g);
  assert.deepEqual(tally.out, { by: null, cause: "trap" });
  assert.equal(tally.knockouts, 0);
  assert.equal(tally.cup.get(0), 1, "the cup's count stays");
});

test("the race shows the top three and the player on one scale", () => {
  const g = createGame(1);
  [0, 8, 4, 2, 6].forEach((score, id) => (g.players[id].score = score));
  assert.deepEqual(cupRace(g).map((r) => [r.player.id, r.to]), [
    [1, 1], [4, 0.75], [2, 0.5], [0, 0],
  ]);
  g.players[0].score = 10;
  assert.deepEqual(cupRace(g).map((r) => r.player.id), [0, 1, 4]);
});

test("the last screen always celebrates something, and only true things", () => {
  const g = createGame(1);
  g.round = 3;
  const tally = createTally();
  const kinds = (best: number) => honors(g, tally, best).map((h) => h.kind);
  g.players.slice(1, 5).forEach((p, i) => (p.score = 9 - i));
  assert.deepEqual(kinds(0), ["round"]);
  tally.cup.set(0, 1).set(2, 3);
  assert.deepEqual(kinds(0), ["knockouts"]);
  assert.equal(honors(g, tally, 0)[0].text, "1 knockout!");
  tally.cup.set(0, 3);
  g.players[0].score = 8;
  assert.deepEqual(kinds(8), ["podium", "knockouts"]);
  assert.deepEqual(kinds(7), ["podium", "best", "knockouts"]);
  g.players[0].score = 9;
  assert.equal(honors(g, tally, 9)[0].text, "Shared cup!");
  g.players[0].score = 10;
  assert.equal(resultLine(g, tally, 9), "You won the cup!");
  assert.ok(honors(g, tally, 9).every((h) => h.spoken.split(" ").length <= 5));
});

test("a child who went out early hears praise that is true", () => {
  const g = createGame(1);
  const tally = createTally();
  g.winner = 3;
  g.players[0].place = 16;
  assert.deepEqual(roundPraise(g, tally), { text: "Good try!", place: 16, beaten: 0 });
  g.players[0].place = 9;
  assert.deepEqual(roundPraise(g, tally), { text: "Good run!", place: 9, beaten: 7 });
  tally.knockouts = 1;
  assert.equal(roundPraise(g, tally).text, "Nice shooting!");
  assert.equal(resultLine(g, tally, 0), "Nice shooting! Next city!");
  g.players[0].place = 2;
  assert.equal(resultLine(g, tally, 0), "2nd place! Great job!");
});

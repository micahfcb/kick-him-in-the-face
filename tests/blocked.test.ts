import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { powerBlock } from "../src/game.ts";
import { createMatch } from "../src/loop/match.ts";
import { obstacle, obstacles } from "../src/ui/blocked.ts";

test("a missing ball and too little energy are different states", () => {
  const { game } = createMatch(0, "easy");
  const me = game.players[0];
  me.ball = null;
  me.energy = 0;
  assert.match(powerBlock(game, "thunder"), /energy/);
  me.energy = 24;
  assert.deepEqual(obstacle(powerBlock(game, "thunder")), { picture: "ball", missing: true });
  me.shield = true;
  assert.deepEqual(obstacle(powerBlock(game, "shield")), { picture: "clock" });
});

test("every pictured reason is one that the rules still give", () => {
  const rules = readFileSync(new URL("../src/game/powers.ts", import.meta.url), "utf8");
  for (const reason of Object.keys(obstacles)) assert.ok(rules.includes(`"${reason}"`), reason);
});

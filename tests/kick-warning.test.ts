import assert from "node:assert/strict";
import { test } from "node:test";
import { createGame, kickLines, kickThreat, step, type Input } from "../src/game.ts";

const idle: Input = { x: 0, z: 0, kick: false, chase: false };
/** The child runs to the right in front of a rival who is 12 units ahead. */
function runner(input: Input, yaw = Math.PI / 2) {
  const g = createGame();
  for (const p of g.players.slice(2)) p.alive = false;
  const [you, rival] = g.players;
  Object.assign(you, { x: 0, z: 0 });
  g.yaw = yaw;
  Object.assign(rival, { x: 0, z: -12, freeze: 100 });
  for (let i = 0; i < 40; i++) step(g, input, 1 / 60);
  Object.assign(rival, { x: you.x, z: you.z - 12 });
  return { you, rival };
}
const swing = (rival: object, x: number, z = 12) => {
  const l = Math.hypot(x, z);
  Object.assign(rival, { windup: 0.5, windupDir: { x: x / l, z: z / l } });
};
const threats = ({ you, rival }: ReturnType<typeof runner>) =>
  kickLines(rival).filter((d) => kickThreat(rival, you, d) > 0).length;

test("a kick aimed ahead of a runner warns, and one behind the runner does not", () => {
  const m = runner({ ...idle, z: -1 });
  swing(m.rival, 6);
  assert.equal(threats(m), 1);
  swing(m.rival, -6);
  assert.equal(threats(m), 0);
});
test("a child who stands still is warned only about the kick that comes straight", () => {
  const m = runner(idle);
  swing(m.rival, 0);
  assert.equal(threats(m), 1);
  swing(m.rival, 6);
  assert.equal(threats(m), 0);
  swing(m.rival, 0, -12);
  assert.equal(threats(m), 0);
});
test("each ball of a triple kick has its own warning", () => {
  const m = runner(idle);
  // The middle ball passes 3 units to the side, and a side ball hits.
  swing(m.rival, Math.tan(0.24) * 12);
  assert.equal(threats(m), 0);
  Object.assign(m.rival, { armed: "triple" });
  assert.equal(threats(m), 1);
});

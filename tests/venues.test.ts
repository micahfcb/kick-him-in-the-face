import test from "node:test";
import assert from "node:assert/strict";
import { cities, teams } from "../src/cities.ts";

test("home teams have stable city codes, countries and distinct two-color kits", () => {
  assert.equal(teams.length, 60);
  assert.equal(teams[0].name, "Houston");
  assert.equal(new Set(teams.map((t) => t.code)).size, teams.length);
  assert.equal(
    new Set(teams.map((t) => t.color + t.accent)).size,
    teams.length,
  );
  for (const t of teams) {
    assert.ok(t.name && t.country && t.flag, t.code);
    for (const color of [t.color, t.accent])
      assert.match(color, /^#[a-f0-9]{6}$/i);
    assert.notEqual(t.color, t.accent);
  }
});

test("the 24 host cities are also selectable by their stable team indices", () => {
  assert.equal(cities.length, 24);
  assert.deepEqual(cities, teams.slice(0, cities.length));
});

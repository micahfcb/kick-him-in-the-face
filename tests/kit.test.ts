import test from "node:test";
import assert from "node:assert/strict";
import { Color } from "three";
import { kitInk, kitNumber } from "../src/kit.ts";
import { teams } from "../src/cities.ts";
import * as screen from "../src/ui/kitColors.ts";

const luminance = (hex: string) => {
  const c = new Color(hex);
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
};
test("every city has readable shirt lettering on its real fabric color", () => {
  for (const team of teams) {
    const a = luminance(team.color);
    const b = luminance(kitInk(team.color));
    const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert.ok(contrast >= 4.5, `${team.name}: ${contrast}`);
  }
});

test("sixteen players have distinct shirt numbers and retain the original eight", () => {
  const numbers = Array.from({ length: 16 }, (_, id) => kitNumber(id));
  assert.equal(new Set(numbers).size, 16);
  assert.deepEqual(numbers.slice(0, 8), [7, 9, 10, 4, 17, 5, 11, 8]);
});

test("the team screen's shirt colours match the kit without loading Three.js", () => {
  for (const { color, accent } of teams)
    for (const value of [color, accent])
      assert.equal(screen.kitInk(value), kitInk(value), value);
  for (let id = 0; id < 32; id++)
    assert.equal(screen.kitNumber(id), kitNumber(id));
});

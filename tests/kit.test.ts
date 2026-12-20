import test from "node:test";
import assert from "node:assert/strict";
import { Color } from "three";
import { kitInk } from "../src/kit.ts";
import { teams } from "../src/cities.ts";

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

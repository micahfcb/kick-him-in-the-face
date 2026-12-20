import test from "node:test";
import assert from "node:assert/strict";
import { drawSky } from "../src/sky.ts";
import type { Weather } from "../src/field.ts";

function paint(weather: Weather, city: number) {
  const calls: unknown[][] = [];
  const gradient = {
    addColorStop: (...args: unknown[]) => calls.push(["stop", ...args]),
  };
  const context = new Proxy(
    {},
    {
      get:
        (_target, key) =>
        (...args: unknown[]) => {
          calls.push([key, ...args]);
          if (String(key).includes("Gradient")) return gradient;
        },
      set: (_target, key, value) => {
        calls.push([key, value === gradient ? "gradient" : value]);
        return true;
      },
    },
  ) as CanvasRenderingContext2D;
  const colors = ["#000000", "#000000", "#000000"];
  drawSky(context, colors, weather, city);
  return { calls, colors };
}

test("venue skies are repeatable and synchronize each weather's fog swatch", () => {
  const swatches = new Set<string>();
  for (const weather of ["clear", "rain", "snow", "sunset"] as const) {
    const result = paint(weather, 0);
    assert.deepEqual(result, paint(weather, 0));
    assert.notDeepEqual(result.calls, paint(weather, 1).calls);
    assert.match(result.colors[1]!, /^#[0-9a-f]{6}$/);
    swatches.add(result.colors[1]!);
    assert.equal(
      result.calls.filter((c) => c[0] === "save").length,
      result.calls.filter((c) => c[0] === "restore").length,
    );
    for (const call of result.calls)
      for (const value of call)
        if (typeof value === "number") assert.ok(Number.isFinite(value));
  }
  assert.equal(swatches.size, 4);
});

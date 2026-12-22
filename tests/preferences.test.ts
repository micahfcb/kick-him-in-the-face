import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validatePreferences } from "../src/ui/preferences.ts";

test("old and damaged saves load with safe values", () => {
  assert.deepEqual(validatePreferences({ muted: true, best: 9, team: 12 }), {
    muted: true,
    best: 9,
    team: 12,
    difficulty: "easy",
  });
  assert.deepEqual(
    validatePreferences({
      muted: "yes",
      best: -3,
      team: 999,
      difficulty: "extreme",
    }),
    { muted: false, best: 0, team: 0, difficulty: "easy" },
  );
});

test("index.html preloads the same picture file that the cover shows", () => {
  const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), "utf8");
  const picture = /cover\.webp\?v=\w+/;
  assert.equal(
    read("../index.html").match(picture)?.[0],
    read("../src/ui/Cover.tsx").match(picture)?.[0],
  );
});

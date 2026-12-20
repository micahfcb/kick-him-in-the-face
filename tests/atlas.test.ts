import test from "node:test";
import assert from "node:assert/strict";
import { places, countryGroups, teamOrder, stepTeam } from "../src/atlas.ts";
import { teams } from "../src/cities.ts";
import worldData from "../src/world.json" with { type: "json" };

const world: Record<string, number[][][]> = worldData;
test("country browsing reaches every saved team exactly once", () => {
  assert.equal(places.length, teams.length);
  assert.equal(countryGroups.length, new Set(teams.map((t) => t.country)).size);
  assert.deepEqual(
    countryGroups.flat().sort((a, b) => a - b),
    teams.map((_, i) => i),
  );
  assert.equal(places[countryGroups[0][0]].city, "Seattle");
  assert.equal(teams[0].code, "HOU");
  assert.notEqual(teamOrder[0], 0);
  for (const indexes of countryGroups) {
    const first = places[indexes[0]];
    assert.ok(first.region && first.country);
    for (const index of indexes) {
      assert.equal(places[index].iso, first.iso);
      assert.equal(places[index].country, first.country);
    }
  }
});

test("all coastlines and country borders are closed paths", () => {
  for (const [key, polygons] of Object.entries(world)) {
    for (const polygon of polygons)
      for (const ring of polygon) {
        assert.ok(ring.length >= 8 && ring.length % 2 === 0, key);
        assert.deepEqual(ring.slice(-2), ring.slice(0, 2), key);
        assert.ok(
          ring.every((n, i) => Math.abs(n) <= (i % 2 ? 90 : 180)),
          key,
        );
      }
  }
});

function inside(ring: number[], x: number, y: number) {
  let hit = false;
  for (let i = 2; i < ring.length; i += 2) {
    const ax = ring[i - 2],
      ay = ring[i - 1],
      bx = ring[i],
      by = ring[i + 1];
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay))
      hit = !hit;
  }
  return hit;
}

test("each pin sits in its highlighted country or on its simplified coastline", () => {
  for (const { iso, lon, lat, city } of places) {
    const land = world[iso];
    assert.ok(land?.length, iso);
    // Coastal cities can lie just offshore after reducing map detail.
    const offsets = [0, -0.08, 0.08];
    assert.ok(
      offsets.some((dx) =>
        offsets.some((dy) =>
          land.some(
            ([shell, ...holes]) =>
              inside(shell, lon + dx, lat + dy) &&
              !holes.some((hole) => inside(hole, lon + dx, lat + dy)),
          ),
        ),
      ),
      city + " in " + iso,
    );
  }
});

test("one carousel wraps, visits each city and reverses rapid alternating steps", () => {
  assert.deepEqual(teamOrder, countryGroups.flat());
  assert.equal(new Set(teamOrder).size, teams.length);
  let current = teamOrder[0];
  const visited = [];
  for (let i = 0; i < teams.length; i++) {
    visited.push(current);
    current = stepTeam(current, 1);
  }
  assert.deepEqual(visited, teamOrder);
  assert.equal(current, teamOrder[0]);
  assert.equal(stepTeam(current, -1), teamOrder.at(-1));
  for (const id of teamOrder) {
    assert.equal(stepTeam(stepTeam(id, 1), -1), id);
    assert.equal(stepTeam(stepTeam(id, -1), 1), id);
  }
});

test("geographic loop keeps nearby cities and sensible continental crossings together", () => {
  const next = (code: string) =>
    teams[
      stepTeam(
        teams.findIndex((t) => t.code === code),
        1,
      )
    ].code;
  for (const [from, to] of [
    ["DAL", "HOU"],
    ["HOU", "MIA"],
    ["NYC", "TOR"],
    ["GDL", "MEX"],
    ["BUE", "MVD"],
    ["BCN", "MRS"],
    ["MAN", "LIV"],
    ["BOM", "CCU"],
    ["OSA", "TYO"],
    ["SYD", "SEA"],
  ]) {
    assert.equal(next(from), to, `${from} → ${to}`);
  }
  for (const id of teamOrder) {
    assert.equal(stepTeam(id, teams.length * 3), id);
    assert.equal(stepTeam(id, -teams.length * 3), id);
  }
});

test("geographic loop reduces total flights including the Pacific seam", () => {
  const radians = Math.PI / 180;
  let distance = 0;
  for (const id of teamOrder) {
    const a = places[id],
      b = places[stepTeam(id, 1)];
    const h =
      Math.sin(((b.lat - a.lat) * radians) / 2) ** 2 +
      Math.cos(a.lat * radians) *
        Math.cos(b.lat * radians) *
        Math.sin(((b.lon - a.lon) * radians) / 2) ** 2;
    distance += 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Previous roster-within-region order: 111,118 km, including Sydney → Houston.
  assert.ok(distance < 90000, `route length ${Math.round(distance)} km`);
});

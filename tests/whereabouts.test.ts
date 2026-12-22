import test from "node:test";
import { Vector3 } from "three";
import assert from "node:assert/strict";
import { createGame, usePower } from "../src/game.ts";
import { followCamera } from "../src/scene/camera.ts";
import { ground } from "../src/field.ts";
import { side, whereabouts } from "../src/loop/whereabouts.ts";

/** Rivals at [right, ahead] of the child. Everybody else is out. */
function field(yaw: number, places: [number, number][]) {
  const g = createGame(1);
  g.goals.forEach((goal, i) => Object.assign(goal, { x: -90, z: i * 30 }));
  g.yaw = yaw;
  const you = g.players[0];
  you.x = 10;
  you.z = -5;
  const x = Math.sin(yaw), z = -Math.cos(yaw);
  g.players.slice(1).forEach((p, i) => {
    const place = places[i];
    p.alive = !!place;
    if (!place) return;
    const [right, ahead] = place;
    p.x = you.x + x * ahead - z * right;
    p.z = you.z + z * ahead + x * right;
  });
  return g;
}
const tablet = (g: ReturnType<typeof field>) => whereabouts(g, 1280, 800);

test("the direction is seen from the child, whichever way they face", () => {
  for (const yaw of [0, 1.2, Math.PI, -2.5]) {
    const g = field(yaw, [[0, 9], [9, 0], [0, -9], [-9, 0], [6, 6], [-6, -6]]);
    const words = new Map(tablet(g).map((r) => [r.id, side(r.angle)]));
    assert.deepEqual(
      [1, 2, 3, 4, 5, 6].map((id) => words.get(id)),
      ["ahead", "on your right", "behind you", "on your left", "ahead on the right", "behind on the left"],
      `yaw ${yaw}`,
    );
  }
});

test("rivals in view come first, and the nearest first in both groups", () => {
  // Ids:             1        2        3        4         5
  const g = field(0.7, [[0, -10], [0, 40], [2, 12], [50, 4], [0, -30]]);
  const list = tablet(g);
  assert.deepEqual(list.map((r) => r.id), [3, 2, 1, 5, 4]);
  assert.deepEqual(list.map((r) => r.inView), [true, true, false, false, false]);
  assert.deepEqual(list.map((r) => r.reach), ["near", "far", "near", "halfway", "far"]);
});

test("a narrower picture shows less to the sides", () => {
  const g = field(0, [[14, 14]]);
  assert.equal(whereabouts(g, 1280, 800)[0].inView, true);
  assert.equal(whereabouts(g, 320, 568)[0].inView, false);
});

test("every rival a strike can hit stays in the list, and no other", () => {
  const g = field(0, [[0, 9], [3, -80], [70, 0], [5, 20]]);
  Object.assign(g.goals[0], { x: g.players[4].x, z: g.players[4].z });
  assert.deepEqual(tablet(g).map((r) => r.id).sort(), [1, 2, 3]);
});

test("in view agrees with the camera of the match", () => {
  let checked = 0;
  for (const [width, height] of [[1280, 800], [1024, 600], [568, 320], [320, 568]])
    for (const yaw of [0, 2.1]) {
      const camera = followCamera();
      camera.resize(width, height);
      for (let right = -40; right <= 40; right += 4)
        for (let ahead = -24; ahead <= 60; ahead += 4) {
          const g = field(yaw, [[right, ahead]]);
          const p = g.players[1];
          camera.snap();
          camera.update(g, g.players[0], 0, false, width, height);
          const at = new Vector3(p.x, ground(p.x, p.z) + 1.1, p.z);
          const depth = -at.clone().applyMatrix4(camera.camera.matrixWorldInverse).z;
          const ndc = at.project(camera.camera);
          const edge = depth < 0.5 ? 9 : Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
          // Hills move a body a little, so the edge itself is left open.
          if (edge > 0.8 && edge < 1.25) continue;
          checked++;
          const [rival] = whereabouts(g, width, height);
          assert.equal(rival.inView, edge < 1, `${width}x${height}: ${right}, ${ahead}`);
        }
    }
  assert.ok(checked > 2000, `${checked}`);
});

test("a shield, a force field and a giant are marked, and change no order", () => {
  const places: [number, number][] = [[0, 9], [3, 14], [-3, 20], [0, 26], [2, 32]];
  const plain = tablet(field(0, places));
  assert.deepEqual(plain.map((r) => r.guarded), [false, false, false, false, false]);
  const g = field(0, places);
  g.players[2].shield = true;
  g.players[3].armor = 4;
  g.players[5].grow = 8;
  // Tiny, Ghost and Speed do not stop a strike.
  Object.assign(g.players[4], { shrink: 5, ghost: 5, speed: 5 });
  const list = tablet(g);
  assert.deepEqual(list.map((r) => r.id), plain.map((r) => r.id));
  assert.deepEqual(list.filter((r) => r.guarded).map((r) => r.id), [2, 3, 5]);
});

test("the mark is true: a strike on a marked rival knocks nobody out", () => {
  for (const guard of [{}, { shield: true }, { armor: 4 }, { grow: 8 }]) {
    const g = field(0, [[0, 9], [0, 30]]);
    Object.assign(g.players[1], { shield: false, armor: 0, grow: 0 }, guard);
    g.players[0].energy = 6;
    const marked = tablet(g).find((r) => r.id === 1)!.guarded;
    assert.equal(usePower(g, "lightning", [1]), true, "it stays a legal target");
    assert.equal(g.players[1].alive, marked, JSON.stringify(guard));
  }
});

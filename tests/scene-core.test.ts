import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { cities } from "../src/cities.ts";
import { ground } from "../src/field.ts";
import { Batch } from "../src/scene/batch.ts";
import { moodFor } from "../src/scene/mood.ts";
import { pitchLook } from "../src/scene/pitch.ts";
import { GROUND_GLSL } from "../src/scene/on-turf.ts";
import { firstStep, qualityLadder, STEPS } from "../src/scene/quality.ts";
import { release } from "../src/scene/release.ts";
import { revealAll } from "../src/scene/warm-up.ts";
import { stage } from "./scene-stage.ts";

test("markers drape over the same slopes as the players walk on", () => {
  const body = GROUND_GLSL.match(/return ([^;]+);/)![1]!.replace(
    /\b(sin|cos)\(/g,
    "Math.$1(",
  );
  const height = new Function("p", `return ${body}`) as (p: {
    x: number;
    y: number;
  }) => number;
  for (let x = -106; x <= 106; x += 7)
    for (let z = -106; z <= 106; z += 7)
      assert.ok(Math.abs(height({ x, y: z }) - ground(x, z)) < 1e-9);
});

test("a batch grows without losing copies and frees its old buffers", () => {
  const batch = new Batch(
    new T.Group(),
    new T.BufferGeometry(),
    new T.MeshBasicMaterial(),
    2,
    { values: true },
  );
  let freed = 0;
  batch.mesh.addEventListener("dispose", () => freed++);
  const m = new T.Matrix4();
  for (const total of [5, 5, 1]) {
    batch.begin();
    for (let i = 0; i < total; i++)
      batch.add(m.makeTranslation(i, 0, 0), new T.Color(i / 8, 0, 0), i);
    batch.end();
    assert.equal(batch.mesh.count, total);
    for (let i = 0; i < total; i++) {
      batch.mesh.getMatrixAt(i, m);
      assert.equal(m.elements[12], i);
      assert.equal(batch.mesh.instanceColor!.getX(i), i / 8);
      assert.equal(batch.mesh.geometry.getAttribute("instanceValue").getX(i), i);
    }
  }
  assert.equal(freed, 2, "2 grows to 4 and 8, then stays");
  batch.begin();
  batch.end();
  assert.equal(batch.mesh.visible, false);
});

test("the warm-up shows every hidden model and puts all of them back", () => {
  const { scene, draw } = stage();
  draw();
  const state = () => {
    const list: unknown[] = [];
    scene.traverse((o) =>
      list.push([o.visible, o.frustumCulled, (o as T.InstancedMesh).count]),
    );
    return list;
  };
  const before = state();
  const restore = revealAll(scene);
  scene.traverse((o) => {
    assert.ok(o.visible && !o.frustumCulled);
    if (o instanceof T.InstancedMesh) assert.ok(o.count > 0, o.name);
  });
  restore();
  assert.deepEqual(state(), before);
});

test("releasing the scene frees each resource once, except what is shared", () => {
  const { scene, draw } = stage();
  draw();
  const freed = new Map<object, number>();
  const watch = (r: T.EventDispatcher<{ dispose: {} }>) => {
    if (freed.has(r)) return;
    freed.set(r, 0);
    r.addEventListener("dispose", () => freed.set(r, freed.get(r)! + 1));
  };
  const texture = new T.Texture(),
    shared = new T.MeshBasicMaterial({ map: texture });
  scene.add(new T.Mesh(new T.BoxGeometry(), shared));
  scene.traverse((o) => {
    if (o instanceof T.InstancedMesh) watch(o as never);
    if (o instanceof T.Mesh || o instanceof T.LineSegments) {
      watch(o.geometry);
      watch(o.material);
    }
  });
  watch(texture as never);
  release(scene, new Set([shared]));
  for (const [resource, times] of freed)
    assert.equal(times, resource === shared || resource === texture ? 0 : 1);
});

test("steady slow frames step the detail down, single hitches do not", () => {
  const ladder = qualityLadder();
  const run = (frames: number, dt: number) => {
    let detail = STEPS[0]!;
    for (let i = 0; i < frames; i++) detail = ladder(dt);
    return STEPS.indexOf(detail);
  };
  assert.equal(run(4, 0.08), 0);
  assert.equal(run(44, 1 / 60), 0);
  assert.equal(run(48, 1 / 40), 1);
  assert.equal(run(600, 0), 1, "a pause decides nothing");
  assert.equal(run(48, 1 / 18), 3, "a very slow sample skips a step");
  assert.equal(run(480, 1 / 30), 3);
  assert.equal(run(384, 1 / 60), 2);
  assert.equal(run(48, 1 / 40), 3, "the better step was too expensive");
  assert.equal(run(480, 1 / 60), 3, "so the next try waits twice as long");
  assert.equal(run(240, 1 / 60), 2);
});

test("a touch device starts lower, and a weak one settles in its first second", () => {
  assert.equal(firstStep(false), 0);
  assert.equal(firstStep(true), 1);
  assert.equal(firstStep(true, 4), 2);
  const ladder = qualityLadder(1);
  let detail = STEPS[1]!;
  for (let i = 0; i < 16; i++) detail = ladder(1 / 30);
  assert.equal(detail, STEPS[2]);
});

test("lower steps drop decoration and resolution only", () => {
  for (let i = 1; i < STEPS.length; i++) {
    const a = STEPS[i - 1]!,
      b = STEPS[i]!;
    assert.ok(b.scale <= a.scale && b.density < a.density && b.tier <= a.tier);
  }
  assert.ok(STEPS.every((s) => s.scale >= 0.7));
});

test("pitch lines stand out in every weather, and stay neutral in evening shade", () => {
  const look = pitchLook();
  const luma = (c: T.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  for (let city = 0; city < cities.length; city++) {
    const mood = moodFor(city), { linePaint, lineShade, turfLight } = look.colors;
    look.paint(mood);
    const line = luma(linePaint.value) + 0.05, grass = luma(turfLight.value) + 0.05;
    assert.ok(line > grass);
    // On snow the grass beside a line is swept dark, which this does not see.
    if (mood.weather !== "snow") assert.ok(line / grass > 2);
    assert.equal(lineShade.value, mood.weather === "sunset" ? 1 : 0);
  }
  look.dispose();
});

test("evening air covers the players less than in other weather", () => {
  const evening = moodFor(4), day = moodFor(0);
  assert.equal(evening.weather, "sunset");
  assert.ok(evening.figures.haze < day.figures.haze && evening.figures.edge < day.figures.edge);
  assert.ok(evening.figures.line > day.figures.line);
});

test("every host city has one steady, readable light", () => {
  for (let city = 0; city < cities.length; city++) {
    const mood = moodFor(city);
    assert.deepEqual(mood, moodFor(city));
    assert.ok(Math.abs(mood.sun.length() - 1) < 1e-9);
    assert.ok(mood.sun.y > 0.25, "low sun must still light the turf");
    const luma = (c: T.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    // Shade is colored and visible, and never brighter than the sun.
    assert.ok(luma(mood.skylight) > 0.25 && luma(mood.skylight) < luma(mood.sunlight));
  }
});

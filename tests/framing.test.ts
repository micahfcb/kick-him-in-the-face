import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { framing, renderPixelRatio, renderBudget } from "../src/framing.ts";

function view(w: number, h: number) {
  const f = framing(w, h);
  const camera = new T.PerspectiveCamera(f.fov, w / h, 0.1, 360);
  camera.position.set(0, f.eye, f.behind);
  camera.lookAt(0, f.target, -f.ahead);
  camera.updateMatrixWorld();
  const ground = (x: number, y: number) => {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x, y), camera);
    return ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      new T.Vector3(),
    )!;
  };
  const feet = new T.Vector3(0, 0, 0).project(camera);
  const head = new T.Vector3(0, 2.5, 0).project(camera);
  const numberTop = new T.Vector3(0, 1.5, 0.31).project(camera);
  const numberBottom = new T.Vector3(0, 1.05, 0.31).project(camera);
  return {
    ...f,
    width: ground(1, feet.y).x * 2,
    depth: ground(0, -0.5).z - ground(0, 0.06).z,
    avatarPixels: ((head.y - feet.y) * h) / 2,
    numberPixels: ((numberTop.y - numberBottom.y) * h) / 2,
    feet: (1 - feet.y) / 2,
  };
}

test("phone landscape and portrait retain the established camera", () => {
  for (const [w, h] of [
    [932, 430],
    [844, 390],
  ]) {
    assert.deepEqual(framing(w!, h!), {
      behind: 10.5,
      eye: 4.1,
      ahead: 5,
      target: 1.5,
      fov: 55,
    });
  }
  assert.deepEqual(framing(430, 932), {
    behind: 14.5,
    eye: 5.5,
    ahead: 5,
    target: 1.75,
    fov: 55,
  });
});

test("tablets expose more playable ground in both directions without losing the jersey", () => {
  const phone = view(932, 430);
  for (const [w, h] of [
    [960, 600],
    [1024, 600],
    [1280, 800],
    [1180, 820],
    [1366, 1024],
    [1440, 900],
  ]) {
    const f = view(w!, h!);
    assert.ok(
      f.width > phone.width * 1.2,
      `${w} width ${f.width / phone.width}`,
    );
    assert.ok(f.depth > phone.depth * 1.6, `${w} depth`);
    assert.ok(f.avatarPixels >= 75, `${w} avatar ${f.avatarPixels}`);
    assert.ok(f.numberPixels >= 12, `${w} number ${f.numberPixels}`);
    assert.ok(f.feet > 0.65 && f.feet < 0.73, `${w} feet ${f.feet}`);
    assert.equal(f.fov, 55);
  }
});

test("browser bars, orientation and huge viewports change framing continuously with a cap", () => {
  for (let h = 390; h < 1400; h++) {
    const a = framing(1440, h),
      b = framing(1440, h + 1);
    assert.ok(Math.abs(a.behind - b.behind) < 0.1);
    assert.ok(a.behind <= 10.5 * 2.15);
  }
  assert.ok(framing(960, 550).behind < framing(960, 600).behind);
  assert.ok(framing(8000, 4000).behind <= 22.575);
});

test("framebuffer budget preserves phone clarity and caps high-DPR tablet shading", () => {
  assert.equal(renderPixelRatio(932, 430, 3), 1.65);
  assert.equal(renderPixelRatio(960, 600, 1), 1);
  for (const [w, h] of [
    [960, 600],
    [1280, 800],
    [1366, 1024],
    [1440, 900],
  ]) {
    const ratio = renderPixelRatio(w!, h!, 3);
    assert.ok(w! * h! * ratio * ratio <= 1_600_001);
    assert.ok(ratio <= 1.65);
  }
  assert.ok(Number.isFinite(renderPixelRatio(0, 0, 2)));
});

test("camera stays inside the 23-unit clear perimeter even at the edge of the field", () => {
  for (const w of [320, 568, 932, 960, 1180, 1920, 4096]) {
    for (const h of [320, 390, 430, 600, 820, 1080, 2160]) {
      assert.ok(framing(w, h).behind < 23);
    }
  }
});

test("isolated hitches preserve detail and sustained low fps only reduces the 3D buffer", () => {
  const sample = renderBudget();
  const advance = (n: number, dt: number) => {
    let scale = 1;
    for (let i = 0; i < n; i++) scale = sample(dt);
    return scale;
  };
  assert.equal(advance(4, 0.08), 1);
  assert.equal(advance(44, 1 / 60), 1);
  assert.equal(advance(48, 1 / 30), 1);
  assert.equal(advance(48, 1 / 22), 0.84);
  assert.equal(advance(96, 1 / 18), 0.72);
  assert.equal(advance(600, 0), 0.72);
  assert.equal(advance(240, 1 / 60), 0.84);
  assert.equal(advance(240, 1 / 60), 1);
});

test("running and turning keep the player fixed on screen across irregular frames", async () => {
  const { followPosition } = await import("../src/framing.ts");
  const f = framing(960, 600);
  const camera = new T.PerspectiveCamera(f.fov, 960 / 600, 0.1, 360);
  const follow = new T.Vector3(), target = new T.Vector3();
  const point = new T.Vector3();
  let yaw = 0, reference: T.Vector3 | undefined;
  for (let frame = 0; frame < 240; frame++) {
    const dt = [1 / 60, 1 / 30, 0.1, 1 / 120, 1 / 45][frame % 5];
    yaw += dt * 0.85;
    target.x += Math.sin(yaw) * 5.78 * dt;
    target.z -= Math.cos(yaw) * 5.78 * dt;
    followPosition(follow, target, dt);
    const x = Math.sin(yaw), z = -Math.cos(yaw);
    camera.position.set(follow.x - x * f.behind * 0.7 - z * 1.65,
      follow.y + f.eye * 0.8, follow.z - z * f.behind * 0.7 + x * 1.65);
    camera.lookAt(follow.x + x * f.ahead - z * 1.65,
      follow.y + f.target, follow.z + z * f.ahead + x * 1.65);
    camera.updateMatrixWorld();
    point.set(target.x, 1.1, target.z).project(camera);
    reference ??= point.clone();
    assert.ok(point.distanceTo(reference) < 1e-12, `screen position moved ${point.distanceTo(reference)}`);
  }
});

test("terrain height stays damped, paused redraws hold height, and warps snap", async () => {
  const { followPosition } = await import("../src/framing.ts");
  const follow = { x: 0, y: 0, z: 0 }, target = { x: 2, y: 1, z: 3 };
  followPosition(follow, target, 0);
  assert.deepEqual(follow, { x: 2, y: 0, z: 3 });
  followPosition(follow, target, 1 / 60);
  assert.ok(follow.y > 0 && follow.y < 0.2);
  followPosition(follow, target, 0, true);
  assert.deepEqual(follow, target);
});

import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { framing, renderPixelRatio, sceneryCutaway } from "../src/framing.ts";

function view(w: number, h: number) {
  const f = framing(w, h);
  const camera = new T.PerspectiveCamera(f.fov, w / h, 0.1, 240);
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

test("perimeter cutaway clears diagonal scenery while retaining ground and far landmarks", () => {
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    const x = Math.sin(a) * 39,
      z = Math.cos(a) * 39;
    const cx = x + Math.sin(a) * 22,
      cz = z + Math.cos(a) * 22;
    const planes = sceneryCutaway(cx, cz, x, z);
    const clipped = (x: number, y: number, z: number) =>
      planes.every((p) => p[0]! * x + p[1]! * y + p[2]! * z + p[3]! < 0);
    assert.ok(clipped((cx + x) / 2, 5, (cz + z) / 2));
    assert.ok(!clipped((cx + x) / 2, 0.1, (cz + z) / 2));
    assert.ok(!clipped(x - Math.sin(a) * 20, 10, z - Math.cos(a) * 20));
    assert.ok(!clipped(cx + Math.cos(a) * 5, 5, cz - Math.sin(a) * 5));
  }
});

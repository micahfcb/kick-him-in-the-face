import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createSky } from "../src/sky.ts";
import type { Weather } from "../src/field.ts";

function paint(weather: Weather, city: number) {
  const scene = new T.Scene();
  const sky = createSky(scene);
  const colors: string[] = [];
  sky.setVenue(colors, weather, city);
  const root = scene.getObjectByName("atmosphere")!;
  const clouds = ["distant-clouds", "wind-clouds"].map(name => root.getObjectByName(name) as T.Mesh<T.BufferGeometry>);
  const result = { colors, geometry: clouds.map(c => Array.from(c.geometry.getAttribute("position").array)),
    tones: clouds.map(c => Array.from(c.geometry.getAttribute("color").array)) };
  sky.dispose();
  return result;
}

test("venue skies are repeatable and synchronize each weather's fog swatch", () => {
  const swatches = new Set<string>();
  for (const weather of ["clear", "rain", "snow", "sunset"] as const) {
    const result = paint(weather, 0);
    assert.deepEqual(result, paint(weather, 0));
    assert.notDeepEqual(result.geometry, paint(weather, 1).geometry);
    assert.match(result.colors[1]!, /^#[0-9a-f]{6}$/);
    swatches.add(result.colors[1]!);
    for (const values of [...result.geometry, ...result.tones]) {
      for (const value of values) assert.ok(Number.isFinite(value));
    }
  }
  assert.equal(swatches.size, 4);
  assert.notDeepEqual(paint("clear", 0).tones, paint("rain", 0).tones);
});

test("sky follows camera translation while cloud wind stays independent of view rotation", () => {
  const scene = new T.Scene();
  const sky = createSky(scene);
  sky.setVenue([], "clear", 0);
  const root = scene.getObjectByName("atmosphere")!;
  const near = root.getObjectByName("wind-clouds") as T.Mesh;
  const far = root.getObjectByName("distant-clouds")!;
  const geometry = near.geometry;
  const camera = new T.PerspectiveCamera();
  camera.position.set(50, 12, -22);
  camera.rotation.set(0.3, 2, 0);
  sky.update(camera, 0.1, false);
  assert.deepEqual(root.position.toArray(), camera.position.toArray());
  assert.equal(root.rotation.y, 0);
  assert.ok(root.renderOrder < -1000);
  assert.ok(near.rotation.y > far.rotation.y && far.rotation.y > 0);
  assert.equal(near.geometry, geometry);
  const angle = near.rotation.y;
  sky.update(camera, 0, false);
  sky.update(camera, 0.1, true);
  sky.update(camera, NaN, false);
  assert.equal(near.rotation.y, angle);
  sky.update(camera, 100, false);
  assert.ok(near.rotation.y - angle <= 0.00101);
  sky.dispose();
  assert.equal(scene.children.length, 0);
});

test("sky stays inside camera far plane and keeps a fixed mobile geometry budget", () => {
  const scene = new T.Scene();
  const sky = createSky(scene);
  const root = scene.getObjectByName("atmosphere")!;
  const clouds = ["distant-clouds", "wind-clouds"].map(name => root.getObjectByName(name) as T.Mesh<T.BufferGeometry>);
  assert.ok(clouds.every(mesh => !mesh.geometry.getAttribute("position")));
  sky.setVenue([], "clear", 0);
  assert.equal(root.children.length, 3);
  let triangles = 0;
  for (const mesh of clouds) {
    const positions = mesh.geometry.getAttribute("position");
    triangles += positions.count / 3;
    for (let i = 0; i < positions.count; i++) {
      assert.ok(Math.hypot(positions.getX(i), positions.getY(i), positions.getZ(i)) < 350);
    }
    assert.equal((mesh.material as T.Material).depthWrite, false);
  }
  assert.ok(triangles < 18000);
  let disposed = 0;
  clouds.forEach(mesh => mesh.geometry.addEventListener("dispose", () => disposed++));
  sky.setVenue([], "snow", 1);
  assert.equal(disposed, 2);
  sky.dispose();
});

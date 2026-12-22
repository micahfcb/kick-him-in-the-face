import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createSky } from "../src/sky.ts";
import type { Weather } from "../src/field.ts";
import { moodFor } from "../src/scene/mood.ts";

/** A host city for each weather. */
const HOSTS: Record<Weather, number> = { clear: 0, rain: 2, sunset: 4, snow: 9 };
const moods = (weather: Weather) => moodFor(HOSTS[weather]);

function paint(weather: Weather, city: number) {
  const scene = new T.Scene();
  const sky = createSky(scene);
  sky.setVenue(moods(weather), city);
  const read = (name: string, attribute: string) =>
    Array.from((scene.getObjectByName(name) as T.Mesh).geometry.getAttribute(attribute).array);
  const result = {
    clouds: ["distant-clouds", "wind-clouds"].flatMap((name) => [read(name, "position"), read(name, "puff")]),
    // The far hills carry the weather's own colors.
    land: read("far-horizon", "position"),
    tones: read("far-horizon", "color"),
  };
  sky.dispose();
  return result;
}

test("venue skies are repeatable and differ between cities and weathers", () => {
  for (const weather of ["clear", "rain", "snow", "sunset"] as const) {
    const result = paint(weather, 0);
    assert.deepEqual(result, paint(weather, 0));
    const other = paint(weather, 1);
    assert.notDeepEqual(result.clouds, other.clouds);
    assert.notDeepEqual(result.land, other.land);
    for (const values of [...result.clouds, result.land, result.tones])
      assert.ok(values.every(Number.isFinite));
  }
  assert.notDeepEqual(paint("clear", 0).tones, paint("rain", 0).tones);
});

test("sky follows camera translation while cloud wind stays independent of view rotation", () => {
  const scene = new T.Scene();
  const sky = createSky(scene);
  sky.setVenue(moods("clear"), 0);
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

test("the sky stays inside the camera's far plane, behind the city, and is cheap", () => {
  const scene = new T.Scene();
  const sky = createSky(scene);
  sky.setVenue(moods("clear"), 0);
  const root = scene.getObjectByName("atmosphere")!;
  let triangles = 0;
  const layers = root.children as T.Mesh<T.BufferGeometry>[];
  for (const mesh of layers) {
    const at = mesh.geometry.getAttribute("position");
    triangles += (mesh.geometry.index?.count ?? at.count) / 3;
    assert.equal((mesh.material as T.Material).depthWrite, mesh.name === "birds");
    for (let i = 0; i < at.count; i++)
      assert.ok(Math.hypot(at.getX(i), at.getY(i), at.getZ(i)) < 350);
  }
  assert.ok(triangles < 3000, `${triangles} triangles`);
  // Blended clouds are drawn with the solid models, before the city covers them.
  for (const name of ["distant-clouds", "wind-clouds"]) {
    const mesh = scene.getObjectByName(name) as T.Mesh;
    assert.equal((mesh.material as T.Material).transparent, false);
    assert.ok(mesh.renderOrder < 0);
  }
  let disposed = 0;
  layers.forEach((mesh) => mesh.geometry.addEventListener("dispose", () => disposed++));
  sky.setVenue(moods("snow"), 1);
  assert.equal(disposed, 3, "clouds and horizon are replaced");
  assert.equal(scene.getObjectByName("balloons")!.visible, false, "no balloons in the snow");
  sky.dispose();
  assert.equal(scene.children.length, 0);
});

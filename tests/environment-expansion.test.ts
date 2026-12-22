import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEnvironment, environmentAssets } from "../src/environment.ts";
import { arenaRadius, ground } from "../src/field.ts";
import type { Frame } from "../src/scene/frame.ts";
import { moodFor } from "../src/scene/mood.ts";
import { turfGeometry, TURF_EDGE } from "../src/scene/pitch.ts";
import { STEPS } from "../src/scene/quality.ts";
import { crowdView, seats } from "../src/scene/venue-crowd.ts";
import { venueView } from "../src/scene/venue.ts";

const triangles = (g: T.BufferGeometry) => g.index!.count / 3;

test("the turf follows the exact ground and stays cheap", () => {
  const turf = turfGeometry(),
    at = turf.getAttribute("position");
  let edge = 0;
  for (let i = 0; i < at.count; i++) {
    assert.ok(Math.abs(at.getY(i) - ground(at.getX(i), at.getZ(i))) < 1e-5);
    edge = Math.max(edge, Math.hypot(at.getX(i), at.getZ(i)));
  }
  assert.ok(edge >= TURF_EDGE, "it reaches under the boards");
  assert.ok(triangles(turf) < 20_000, `${triangles(turf)} triangles`);
  // A boot stands on the true ground; the flat triangle below must be close.
  let gap = 0;
  const index = turf.index!;
  for (let i = 0; i < index.count; i += 3) {
    const v = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(at, index.getX(i + k)));
    const middle = v[0]!.add(v[1]!).add(v[2]!).divideScalar(3);
    gap = Math.max(gap, Math.abs(middle.y - ground(middle.x, middle.z)));
  }
  assert.ok(gap < 0.02, `largest gap ${gap}`);
});

test("all 24 cities keep the stadium and skyline outside the follow camera's reach", () => {
  const assets = environmentAssets();
  const looks = new Set<string>();
  for (let city = 0; city < 24; city++) {
    const env = createEnvironment(city, assets);
    let total = 0;
    for (const slice of env.scenery.children as T.Mesh[]) {
      assert.ok(slice.frustumCulled, "slices behind the camera are skipped");
      assert.equal(slice.castShadow, false);
      const at = slice.geometry.getAttribute("position"),
        normal = slice.geometry.getAttribute("normal");
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
        assert.ok(Number.isFinite(x + y + z), `city ${city}`);
        const far = Math.hypot(x, z);
        assert.ok(far > arenaRadius + 23, `city ${city}: something stands at ${x}, ${y}, ${z}`);
        // The camera sees 360 units and can stand 126 units from the center,
        // so walls that face the pitch must not lie farther out than this.
        const facing = -(x * normal.getX(i) + z * normal.getZ(i)) / far;
        if (facing > 0.2) assert.ok(far < 236.5, `city ${city} would be cut off at ${far}`);
      }
      total += triangles(slice.geometry);
    }
    assert.equal(env.scenery.children.length, 8);
    assert.ok(total > 12_000 && total < 75_000, `city ${city} has ${total} triangles`);
    looks.add(String(total));
    env.dispose();
    assert.equal(env.group.children.length, 0);
  }
  assert.ok(looks.size > 20, "each city has its own shapes");
  assets.dispose();
});

test("the same city is built the same way on each visit", () => {
  const build = () => {
    const env = createEnvironment(5);
    const all = (env.scenery.children as T.Mesh[]).map((m) => Array.from(m.geometry.getAttribute("position").array));
    env.dispose();
    return all;
  };
  assert.deepEqual(build(), build());
});

test("spectators sit in the stands, keep the tunnel free and wear the city's colors", () => {
  for (const city of [0, 7, 14]) {
    const people = seats(city, { main: "#ff681f", second: "#132849" });
    assert.ok(people.length > 5000 && people.length < 12_000, `${people.length} fans`);
    for (const p of people) {
      assert.ok(Math.hypot(p.x, p.z) > arenaRadius + 26 && p.y > 1);
      if (p.y < 3) assert.ok(p.z > 0 || Math.abs(p.x) > 4, "nobody sits in the tunnel");
    }
    assert.ok(people.some((p) => p.fan === 1), "the player has fans everywhere");
  }
});

/** A frame with only what the crowd reads. */
function crowdFrame(change: Partial<Frame> = {}, events: { kind: string; source?: number }[] = []) {
  return {
    game: { players: [{ team: 0 }], events, winner: null },
    dt: 1 / 60,
    reduce: false,
    detail: STEPS[1]!,
    camera: new T.PerspectiveCamera(),
    ...change,
  } as unknown as Frame;
}

test("the crowd jumps after a knockout, calms down, and holds still with reduced motion", () => {
  const scene = new T.Scene(),
    crowd = crowdView(scene);
  crowd.fill(0, { main: "#ff681f", second: "#132849" });
  const mesh = scene.children[0] as T.Mesh;
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" } as unknown as T.WebGLProgramParametersWithUniforms;
  (mesh.material as T.Material).onBeforeCompile(shader, null as never);
  const cheer = shader.uniforms.uCheer!.value as T.Vector4;
  crowd.draw(crowdFrame());
  assert.equal(cheer.x, 0);
  crowd.draw(crowdFrame({}, [{ kind: "out", source: 0 }]));
  assert.ok(cheer.x > 1);
  for (let i = 0; i < 240; i++) crowd.draw(crowdFrame());
  assert.equal(cheer.x, 0);
  crowd.draw(crowdFrame({ reduce: true }, [{ kind: "out", source: 0 }]));
  assert.equal(cheer.w, 0, "no hops");
  assert.equal(cheer.z, 0, "no wave");
  assert.equal(shader.uniforms.uFlash!.value, 0, "no camera flashes");
  const shown = () => (scene.children as T.Mesh<T.InstancedBufferGeometry>[]).reduce((n, m) => n + (m.visible ? m.geometry.instanceCount : 0), 0);
  crowd.draw(crowdFrame({ detail: STEPS[0]! }));
  const full = shown();
  crowd.draw(crowdFrame({ detail: STEPS[3]! }));
  assert.ok(shown() < full * 0.6, "slow devices draw fewer spectators");
  crowd.dispose();
  assert.equal(scene.children.length, 0);
});

test("a match frees each city it leaves and everything at the end", () => {
  const scene = new T.Scene(),
    venue = venueView(scene);
  const freed = new Map<object, number>(),
    names = new Map<object, string>();
  const watch = () =>
    scene.traverse((o) => {
      const m = o as T.Mesh;
      if (!m.geometry) return;
      for (const r of [m.geometry, m.material as T.Material]) {
        if (freed.has(r)) continue;
        freed.set(r, 0);
        names.set(r, `${m.name} ${r.type}`);
        r.addEventListener("dispose", () => freed.set(r, freed.get(r)! + 1));
      }
    });
  const parts: number[] = [];
  for (const city of [0, 9, 4]) {
    venue.visit(city, moodFor(city));
    watch();
    let n = 0;
    scene.traverse(() => n++);
    parts.push(n);
  }
  assert.equal(new Set(parts).size, 1, "no city leaves parts behind");
  venue.dispose();
  for (const [resource, times] of freed)
    assert.ok(times > 0, `${names.get(resource)} is still held`);
  assert.equal(scene.children.length, 0);
});

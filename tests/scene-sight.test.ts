import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { aerialVisuals } from "../src/aerial.ts";
import { ground } from "../src/field.ts";
import type { Game, Player } from "../src/game.ts";
import { arenaView } from "../src/scene/arena.ts";
import { beaconsView } from "../src/scene/beacons.ts";
import type { Frame } from "../src/scene/frame.ts";
import { momentsView } from "../src/scene/moments.ts";
import { moodFor } from "../src/scene/mood.ts";
import { STEPS } from "../src/scene/quality.ts";
import type { ToonMaterial } from "../src/scene/toon.ts";
import { stage } from "./scene-stage.ts";

/** The match as the scene draws it, with moments and signs. */
function match(reduce = false, width = 1280, height = 800) {
  const s = stage(),
    { game, scene, view, players, particles } = s,
    hero = game.players[0]!;
  const beacons = beaconsView(scene),
    moments = momentsView(scene, scene, particles, beacons);
  game.pickups.length = game.cars.length = game.crates.length = 0;
  hero.x = 0;
  hero.z = 20;
  hero.dx = 0;
  hero.dz = -1;
  game.yaw = 0;
  // Nobody else is near, and nobody needs a ball.
  for (const p of game.players.slice(1)) Object.assign(p, { x: p.id * 3 - 24, z: -50, shield: false });
  hero.ball ??= 0;
  view.resize(width, height);
  const frame = {
    game, dt: 1 / 60, elapsed: 0, reduce, hero, camera: view.camera, frustum: view.frustum,
    width, height, detail: STEPS[0]!, mood: moodFor(0), show: null,
  } as Frame;
  const draw = (n = 1) => {
    for (let i = 0; i < n; i++) {
      frame.elapsed += frame.dt;
      view.update(game, hero, frame.dt, reduce, width, height);
      players.draw(frame);
      moments.draw(frame);
      particles.draw(frame);
      beacons.draw(frame, players.actors);
      game.events.length = 0;
    }
  };
  draw();
  const at = new T.Vector3();
  /** Copies of a kit batch: where they are, and where on the screen. */
  const copies = (name: string) => {
    const mesh = scene.getObjectByName(name) as T.InstancedMesh;
    return Array.from({ length: mesh.count }, (_, i) => {
      const m = Array.from(mesh.instanceMatrix.array.slice(i * 16, i * 16 + 16)),
        color = new T.Color().fromArray(mesh.instanceColor!.array, i * 3);
      at.set(m[12]!, m[13]!, m[14]!);
      const world = at.clone(),
        depth = -at.clone().applyMatrix4(view.camera.matrixWorldInverse).z;
      at.project(view.camera);
      return { world, depth, size: m[0]!, color, x: ((at.x + 1) * width) / 2, y: ((1 - at.y) * height) / 2 };
    });
  };
  return { ...s, beacons, hero, frame, draw, copies, width, height };
}
const strike = (game: Game, ...hit: Player[]) => {
  game.events.push({ kind: "power", power: "lightning", x: 0, z: 20, player: 0, source: 0, text: "" });
  for (const p of hit) {
    p.alive = false;
    p.outBy = "ball";
    game.events.push({ kind: "out", x: p.x, z: p.z, player: p.id, source: 0, text: "" });
  }
};
const jerseys = (m: ReturnType<typeof match>, p: Player) => {
  const color = new T.Color(p.color);
  return m.copies("signs").filter((c) => Math.abs(c.color.r - color.r) + Math.abs(c.color.g - color.g) + Math.abs(c.color.b - color.b) < 0.001);
};

test("lightning out of view strikes on the screen, on the true side of the rival", () => {
  for (const [width, height] of [[1280, 800], [1024, 600]] as const)
    for (const [x, z, side] of [[-45, 16, -1], [45, 16, 1], [-6, 60, -1], [6, 60, 1], [0, 50, 0]] as const) {
      const m = match(false, width, height),
        rival = m.game.players[1]!;
      Object.assign(rival, { x, z, color: "#2468ac" });
      strike(m.game, rival);
      m.draw();
      // One bolt on the pitch and one on the screen.
      const bolts = m.copies("bolts");
      assert.equal(bolts.length, 2, `${x} ${z}`);
      assert.ok(bolts.some((b) => b.depth > 0 && b.depth < 4 && b.x > 0 && b.x < width), "a bolt right before the lens");
      m.draw(20);
      const [jersey] = jerseys(m, rival);
      assert.ok(jersey, `no jersey for ${x} ${z}`);
      assert.ok(jersey.x > 50 && jersey.x < width - 50 && jersey.y > 90 && jersey.y < height - 40);
      if (side) assert.equal(Math.sign(jersey.x - width / 2), side, `${x} ${z}: ${jersey.x}`);
      // Never over the player.
      const you = new T.Vector3(0, ground(0, 20) + 1.2, 20).project(m.view.camera);
      assert.ok(Math.hypot(jersey.x - ((you.x + 1) * width) / 2, jersey.y - ((1 - you.y) * height) / 2) > 110);
      m.draw(130);
      assert.equal(jerseys(m, rival).length, 0, "the mark ends within 2.5 s");
      assert.equal(m.copies("bolts").length, 0);
    }
});

test("lightning in view needs no second bolt, but still shows whose jersey it was", () => {
  const m = match(),
    rival = m.game.players[1]!;
  Object.assign(rival, { x: 2, z: -30, color: "#2468ac" });
  strike(m.game, rival);
  m.draw();
  assert.equal(m.copies("bolts").length, 1);
  m.draw(20);
  assert.equal(jerseys(m, rival).length, 1);
});

test("lightning that a rival's shield or force field stops still shows", () => {
  for (const result of ["saved", "blocked"] as const) {
    const m = match(),
      rival = m.game.players[1]!;
    Object.assign(rival, { x: -45, z: 16, color: "#2468ac" });
    strike(m.game);
    m.game.events[0]!.targets = [{ id: 1, result }];
    m.draw();
    assert.equal(m.copies("bolts").length, 2);
    m.draw(20);
    assert.equal(jerseys(m, rival).length, 1);
  }
});

test("with reduced motion a strike is a still jersey without bolts", () => {
  const m = match(true),
    rival = m.game.players[1]!;
  Object.assign(rival, { x: -45, z: 16, color: "#2468ac" });
  strike(m.game, rival);
  m.draw();
  assert.equal(m.copies("bolts").length, 0);
  const [before] = jerseys(m, rival);
  m.draw(30);
  const [after] = jerseys(m, rival);
  assert.ok(before && after && Math.abs(before.size - after.size) < 1e-4);
});

test("danger keeps its picture during a strike, and there are never more than three", () => {
  const m = match(),
    [, a, b, kicker] = m.game.players as [Player, Player, Player, Player];
  Object.assign(a, { x: -45, z: 16, color: "#2468ac" });
  Object.assign(b, { x: 45, z: 16, color: "#ac6824" });
  Object.assign(kicker, { x: 0.5, z: 34, windup: 0.4, windupDir: { x: 0, z: -1 } });
  m.game.crates.push({ x: 80, z: 20, remaining: 5, duration: 5 });
  strike(m.game, a, b);
  m.draw(15);
  assert.equal(jerseys(m, a).length + jerseys(m, b).length, 2);
  const red = new T.Color("#ff4a38"),
    gold = new T.Color("#ffcb55"),
    arrows = (c: T.Color) => m.copies("signs").filter((s) => Math.abs(s.color.r - c.r) + Math.abs(s.color.g - c.g) < 0.001).length;
  assert.equal(arrows(red), 1, "the kick from behind");
  assert.equal(arrows(gold), 0, "the crate waits");
});

test("a rival that hides number 7 turns see-through, and nobody else does", () => {
  const m = match(),
    rival = m.game.players[1]!,
    thin = () => m.players.actors[1]!.thin.value;
  const stand = (x: number, z: number) => {
    Object.assign(rival, { x, z, shield: true });
    m.draw(3);
  };
  stand(0.2, 21.5);
  assert.ok(thin() > 0.95, "between the camera and the player");
  assert.equal(m.players.actors[1]!.hull.visible, false);
  stand(0.1, 20.1);
  assert.ok(thin() > 0.8, "on the same spot");
  stand(3.5, 21);
  assert.equal(thin(), 0, "beside");
  stand(0.1, 16);
  assert.equal(thin(), 0, "behind the player as we look");
  assert.equal(m.players.actors[0]!.thin.value, 0);
  // It moves in without a jump.
  let last = 0;
  for (let x = 3.5; x > 0; x -= 0.05) {
    stand(x, 21.5);
    assert.ok(Math.abs(thin() - last) < 0.3, `jump at ${x}`);
    last = thin();
  }
});

test("the shield of a rival fades before the player, and the player's own is marked", () => {
  const m = match(),
    rival = m.game.players[1]!,
    values = () => {
      const { mesh, n } = { mesh: m.batch("bubble"), n: m.batch("bubble").count };
      return Array.from(mesh.geometry.getAttribute("instanceValue").array.slice(0, n));
    };
  Object.assign(rival, { x: 6, z: 18, shield: true });
  m.draw(2);
  const [clear] = values();
  Object.assign(rival, { x: 0.3, z: 21 });
  m.draw(2);
  const [faded] = values();
  assert.ok(faded! < clear! * 0.5 && faded! > 0.1, `${clear} ${faded}`);
  m.hero.shield = true;
  m.draw(2);
  assert.deepEqual(values().map((v) => Math.floor(v)), [3, 0]);
});

test("all athletes still share one program", () => {
  const { players } = stage(),
    keys = new Set(players.actors.map((a) => (a.mesh.material as ToonMaterial).customProgramCacheKey()));
  assert.equal(keys.size, 1);
  assert.match([...keys][0]!, /uThin/);
});

test("no small effect flies in front of the player's back", () => {
  const m = match(),
    { hero, view } = m,
    chest = new T.Vector3(hero.x, ground(hero.x, hero.z) + 1.45, hero.z),
    depth = -chest.clone().applyMatrix4(view.camera.matrixWorldInverse).z;
  let seen = 0;
  for (let round = 0; round < 12; round++) {
    m.game.events.push({ kind: "pickup", x: hero.x, z: hero.z, player: 0, text: "" }, { kind: "steal", x: hero.x, z: hero.z, player: 0, text: "" });
    for (let i = 0; i < 36; i++) {
      m.draw();
      const you = chest.clone().project(view.camera),
        x = ((you.x + 1) * m.width) / 2,
        y = ((1 - you.y) * m.height) / 2;
      for (const c of m.copies("cards")) {
        if (c.world.distanceTo(chest) > 3) continue;
        seen++;
        const covers = c.depth < depth - 0.2 && c.size > 0.05 && Math.abs(c.x - x) < 18 && Math.abs(c.y - y) < 24;
        assert.ok(!covers, `a picture of ${c.size.toFixed(2)} at ${c.x - x}, ${c.y - y}`);
      }
    }
  }
  assert.ok(seen > 200, "the stars are still there");
});

test("the picture of a power leaves the rival straight ahead in view", () => {
  const m = match(),
    ahead = new T.Vector3(0, ground(0, 11) + 1.2, 11);
  m.game.events.push({ kind: "power", power: "shield", x: 0, z: 20, player: 0, source: 0, text: "" });
  for (let i = 0; i < 50; i++) {
    m.draw();
    const at = ahead.clone().project(m.view.camera),
      x = ((at.x + 1) * m.width) / 2;
    for (const s of m.copies("signs")) if (s.size > 1) assert.ok(Math.abs(s.x - x) > 70, `${s.x - x}`);
  }
});

test("a player who is out is drawn before the car that did it", () => {
  const m = match();
  const calls: number[][] = [],
    renderer = { getContext: () => ({ depthRange: (a: number, b: number) => calls.push([a, b]) }) };
  const show = () => {
    calls.length = 0;
    const { mesh } = m.players.actors[0]!;
    (mesh.onBeforeRender as Function)(renderer);
    (mesh.onAfterRender as Function)(renderer);
    return calls;
  };
  assert.equal(show().length, 0, "nothing changes in play");
  m.hero.alive = false;
  m.hero.outBy = "car";
  m.draw(4);
  assert.deepEqual(show(), [[0, 0.02], [0, 1]], "and the depth range is put back");
});

test("the results hide the ring of light", () => {
  const scene = new T.Scene(),
    m = match(),
    arena = arenaView(scene);
  const visible = () => scene.children.map((c) => c.visible);
  arena.draw({ ...m.frame, show: { cup: false, age: 1 } });
  assert.deepEqual(visible(), [false, false]);
  arena.draw(m.frame);
  assert.deepEqual(visible(), [true, true]);
});

/** The player's head and back on the screen, in pixels. */
const back = (m: ReturnType<typeof match>) => {
  const at = (y: number) => {
    const v = new T.Vector3(m.hero.x, ground(m.hero.x, m.hero.z) + y, m.hero.z).project(m.view.camera);
    return { x: ((v.x + 1) * m.width) / 2, y: ((1 - v.y) * m.height) / 2 };
  };
  return { x: at(1).x, top: at(2.05).y, low: at(1).y };
};

test("no sign of a danger lies on the player's head or back, and none gets lost", () => {
  for (const [width, height] of [[1280, 800], [1024, 600], [667, 375]] as const) {
    const m = match(false, width, height),
      { game, hero } = m,
      aerial = aerialVisuals(m.scene);
    let last: number | null = null;
    for (let z = 14; z < (height < 400 ? 24 : 27); z += 0.1) {
      game.shots = [{ x: 9, z: -8, y: 14, tx: 0.2, tz: z, kind: "laser", remaining: 2, duration: 3.2 }];
      m.view.update(game, hero, 1 / 60, false, width, height);
      m.players.draw(m.frame);
      aerial.draw(game, 1, true);
      m.particles.draw(m.frame);
      m.beacons.draw(m.frame, m.players.actors);
      const sign = m.copies("signs").find((s) => s.depth > 2);
      assert.ok(sign, `no sign at ${z}`);
      const px = height / (2 * Math.tan(T.MathUtils.degToRad(m.view.camera.fov / 2))) / sign.depth,
        half = (sign.size * px) / 2,
        b = back(m);
      const over = sign.y + half * 0.85 > b.top && sign.y - half * 0.85 < b.low && Math.abs(sign.x - b.x) < half * 0.5;
      assert.ok(!over, `${width}: circle at ${z.toFixed(1)}`);
      if (last !== null) assert.ok(Math.abs(sign.y - last) < height * 0.12, `a jump of ${sign.y - last} at ${z.toFixed(1)}`);
      last = sign.y;
    }
  }
});

test("a crate that lands on the player turns see-through, and a crate beside does not", () => {
  const land = (x: number, z: number) => {
    const m = match(),
      material = m.batch("crateGlass").material as ToonMaterial;
    m.game.crates.push({ x, z, remaining: 0.3, duration: 5 });
    m.view.update(m.game, m.hero, 1 / 60, false, m.width, m.height);
    m.players.draw(m.frame);
    m.pickups.draw(m.frame);
    return { glass: m.batch("crateGlass").count, solid: m.batch("gift").count, thin: material.hooks.uniforms!.uThin!.value as number, keys: [material.customProgramCacheKey(), (m.batch("gift").material as ToonMaterial).customProgramCacheKey()] };
  };
  for (const [x, z] of [[0, 20], [0.4, 20.8], [0.2, 22.5]] as const) {
    const c = land(x, z);
    assert.deepEqual([c.glass, c.solid], [1, 0]);
    assert.ok(c.thin > 1, `${c.thin}`);
    assert.equal(c.keys[0], c.keys[1], "no other program");
  }
  const beside = land(6, 18);
  assert.deepEqual([beside.glass, beside.solid], [0, 1]);
});

test("the burst of a landing stands behind the player", () => {
  const m = match();
  m.game.events.push({ kind: "crate", x: 0.2, z: 22.4, player: 0, source: 1, text: "" });
  m.view.update(m.game, m.hero, 1 / 60, false, m.width, m.height);
  m.players.draw(m.frame);
  m.pickups.draw(m.frame);
  m.particles.draw(m.frame);
  m.game.events.length = 0;
  m.draw(4);
  const spikes = m.scene.getObjectByName("spikes") as T.InstancedMesh,
    away = m.view.camera.position.distanceTo(new T.Vector3(0, 1.2, 20));
  assert.ok(spikes.count > 0);
  for (let i = 0; i < spikes.count; i++) {
    const e = spikes.instanceMatrix.array.slice(i * 16, i * 16 + 16),
      at = new T.Vector3(e[12], e[13], e[14]);
    assert.ok(m.view.camera.position.distanceTo(at) - e[4]! > away, "pushed behind the player");
  }
});

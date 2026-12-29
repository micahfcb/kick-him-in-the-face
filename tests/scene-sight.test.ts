import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { aerialVisuals } from "../src/aerial.ts";
import { ground } from "../src/field.ts";
import { LASER_RADIUS, playerScale, type Game, type Player } from "../src/game.ts";
import { predictRim, trackRim } from "../src/game/rim.ts";
import { cell } from "../src/scene/action-kit.ts";
import { arenaView } from "../src/scene/arena.ts";
import { beaconsView } from "../src/scene/beacons.ts";
import type { Frame } from "../src/scene/frame.ts";
import { guidesView } from "../src/scene/guides.ts";
import { momentsView } from "../src/scene/moments.ts";
import { moodFor } from "../src/scene/mood.ts";
import { STEPS } from "../src/scene/quality.ts";
import { inSight, sight } from "../src/scene/sight.ts";
import type { ToonMaterial } from "../src/scene/toon.ts";
import { car, stage } from "./scene-stage.ts";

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
  game.events.push({ kind: "power", power: "lightning", x: 0, z: 20, player: 0, source: 0, text: "",
    targets: hit.map((p) => ({ id: p.id, result: "out" })),
  });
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

test("lightning in view shows the jersey after the tumble", () => {
  const m = match(),
    rival = m.game.players[1]!;
  Object.assign(rival, { x: 2, z: -30, color: "#2468ac" });
  strike(m.game, rival);
  m.draw();
  assert.equal(m.copies("bolts").length, 1);
  m.draw(33);
  assert.equal(jerseys(m, rival).length, 0);
  m.draw(21);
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

test("an off-screen rim laser warns before its fixed circle is nearby", () => {
  const m = match();
  const { game, hero } = m;
  game.radius = 50;
  for (let i = 0; i <= 135; i++) {
    const angle = i * 0.11 / 49;
    Object.assign(hero, { x: 49 * Math.cos(angle), z: 49 * Math.sin(angle) });
    trackRim(game, m.frame.dt);
  }
  const target = predictRim(game, hero, 2.75);
  assert.ok(target && Math.hypot(target.x - hero.x, target.z - hero.z) > LASER_RADIUS + 6);
  game.shots.push({ x: hero.x, y: 12, z: hero.z, tx: target.x, tz: target.z, kind: "laser", remaining: 3.2, duration: 3.2 });
  m.draw(30);
  const signs = m.batch("signs"), codes = signs.geometry.getAttribute("instanceValue");
  assert.ok(Array.from({ length: signs.count }, (_, i) => Math.floor(codes.getX(i)) % 64).includes(cell("laser")));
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

test("ground warnings stay clear of the player, with an edge handoff for moving dangers", () => {
  for (const [width, height] of [[1280, 800], [1024, 600], [667, 375]] as const) {
    for (const kind of ["laser", "trap", "car"] as const) {
      const m = match(false, width, height),
        { game, hero } = m,
        aerial = aerialVisuals(m.scene);
      let last: number | null = null, handedOff = false, faded = false;
      // A laser farther than this from the player is no danger to them.
      const end = kind === "laser" ? hero.z + LASER_RADIUS + 5.9 : 34;
      for (let z = 14; z < end; z += 0.2) {
        if (kind === "laser")
          game.shots = [{ x: 9, z: -8, y: 14, tx: 0.2, tz: z, kind: "laser", remaining: 2, duration: 3.2 }];
        else if (kind === "trap")
          game.pickups = [{ x: 5, z, kind: "trap", arm: 0 }];
        else
          game.cars = [{ ...car(5, z, "truck"), warning: 0 }];
        m.view.update(game, hero, 1 / 60, false, width, height);
        m.players.draw(m.frame);
        aerial.draw(game, 1, true);
        m.pickups.draw(m.frame);
        m.cars.draw(m.frame);
        m.particles.draw(m.frame);
        m.beacons.draw(m.frame, m.players.actors);
        const mesh = m.batch("signs"), values = mesh.geometry.getAttribute("instanceValue");
        const signs = m.copies("signs").map((sign, i) => ({
          ...sign, picture: Math.floor(values.getX(i)) % 64, opacity: values.getX(i) % 1,
        })).filter((sign) => sign.picture !== cell("arrow"));
        if (kind === "trap" && signs.length === 0) {
          assert.equal(mesh.count, 0, "a trap has no edge arrow");
          handedOff = true;
          continue;
        }
        assert.equal(signs.length, 1, `${kind} at ${z.toFixed(1)}`);
        const [sign] = signs;
        if (sign!.depth < 2) {
          assert.notEqual(kind, "trap", "a trap never gets an edge picture");
          assert.equal(sign!.picture, cell(kind === "car" ? "car" : "laser"));
          assert.ok(sign!.y < height && sign!.y > height * 0.5);
          const arrow = m.copies("signs").find((_, i) => Math.floor(values.getX(i)) % 64 === cell("arrow"));
          assert.ok(arrow && arrow.x >= 17 && arrow.x <= width - 17 && arrow.y <= height - 17);
          handedOff = true;
          continue;
        }
        assert.ok(!handedOff, "the warning stays on the edge after the pitch has left the view");
        assert.equal(sign!.picture, cell("bang"));
        faded ||= sign!.opacity < 0.9;
        const px = height / (2 * Math.tan(T.MathUtils.degToRad(m.view.camera.fov / 2))) / sign!.depth,
          half = (sign!.size * px) / 2,
          b = back(m);
        const over = sign!.y + half * 0.85 > b.top && sign!.y - half * 0.85 < b.low && Math.abs(sign!.x - b.x) < half * 0.5;
        assert.ok(!over, `${width}: ${kind} at ${z.toFixed(1)}`);
        if (last !== null) assert.ok(Math.abs(sign!.y - last) < height * 0.12);
        last = sign!.y;
      }
      assert.ok(handedOff && faded, kind);
    }
  }
});

test("a danger far behind the player, or a car that still counts down, gives no edge cue", () => {
  const cues = (add: (m: ReturnType<typeof match>) => void) => {
    const m = match();
    add(m);
    m.draw(2);
    const values = m.batch("signs").geometry.getAttribute("instanceValue");
    return m.copies("signs").filter((_, i) => [cell("car"), cell("laser")].includes(Math.floor(values.getX(i)) % 64)).length;
  };
  const laser = (behind: number) => (m: ReturnType<typeof match>) =>
    void m.game.shots.push({ x: 0, z: 0, y: 11, tx: m.hero.x, tz: m.hero.z + behind, kind: "laser", remaining: 3, duration: 3.2 });
  const truck = (behind: number, warning: number) => (m: ReturnType<typeof match>) =>
    void m.game.cars.push({ ...car(m.hero.x, m.hero.z + behind, "truck"), warning });
  assert.equal(cues(laser(9)), 1);
  assert.equal(cues(laser(30)), 0);
  assert.equal(cues(truck(12, 0)), 1);
  assert.equal(cues(truck(30, 0)), 0);
  assert.equal(cues(truck(12, 2)), 0);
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

test("the kick crescent follows the right boot on turns and at each player size", () => {
  for (const [id, scale, yaw, x, z, expectedSize] of [
    [0, "normal", 0, 0, 20, 1],
    [0, "grow", 1.4, 0, 0, 1.65],
    [1, "shrink", -1.7, -4, 14, 0.65],
  ] as const) {
    const m = match();
    const p = m.game.players[id]!;
    Object.assign(p, { x, z, dx: Math.sin(yaw), dz: -Math.cos(yaw) });
    if (scale !== "normal") p[scale] = 4;
    assert.equal(playerScale(p), expectedSize);
    m.draw(30);
    assert.ok(Math.abs(m.players.actors[id]!.body.scale.y - expectedSize) < 0.01);
    m.game.events.push({ kind: "kick", player: id, x, z, text: "" });
    const cards = m.batch("cards"), matrix = new T.Matrix4(), tip = new T.Vector3(), toe = new T.Vector3();
    for (let i = 0; i < 8; i++) {
      m.draw();
      const codes = cards.geometry.getAttribute("instanceValue");
      const at = Array.from({ length: cards.count }, (_, j) => j).find((j) =>
        Math.floor(codes.getX(j)) === 3 * 64 + cell("swoosh"));
      if (i === 0) {
        assert.equal(at, undefined, "the leg is still cocked");
        continue;
      }
      assert.notEqual(at, undefined);
      cards.getMatrixAt(at!, matrix);
      tip.set(20 / 128 - 0.5, 0.5 - 8 / 128, 0).applyMatrix4(matrix);
      m.players.actors[id]!.kickingFoot.localToWorld(toe.set(0, -0.045, -0.24));
      assert.ok(tip.distanceTo(toe) < 0.16, `the crescent ends at the boot: ${tip.distanceTo(toe)}`);
      assert.equal((cards.material as T.Material).depthTest, true);
      assert.equal(m.copies("signs").length, 0);
      const blades = Array.from({ length: cards.count }, (_, j) => Math.floor(codes.getX(j)))
        .filter((code) => code === 64 + cell("blade"));
      assert.equal(blades.length, 4, "the boot releases one small handful of grass");
    }
    m.draw(12);
    assert.equal(cards.count, 0);
  }
});

test("a simultaneous pair of own knockouts shares one star behind the tumble", () => {
  for (const reduce of [false, true]) {
    const m = match(reduce);
    const a = m.game.players[1]!, b = m.game.players[2]!;
    Object.assign(a, { x: -4, z: -30, color: "#2468ac" });
    Object.assign(b, { x: 3, z: 13, color: "#ac6824" });
    for (const p of [a, b]) {
      Object.assign(p, { alive: false, outBy: "ball" });
      m.game.events.push({ kind: "out", player: p.id, source: 0, x: p.x, z: p.z, text: "" });
    }
    m.hero.ball = null;
    Object.assign(m.game.balls[0]!, { x: 4, z: 15, holder: null, owner: null, hot: false });
    const guides = guidesView(m.scene), cards = m.batch("cards");
    const stars = m.batch("spikes"), transform = new T.Matrix4();
    let firstSize: number | undefined;
    for (let i = 0; i < 45; i++) {
      m.draw();
      assert.ok(m.players.actors[1]!.root.visible && m.players.actors[2]!.root.visible);
      if (i < 44 || reduce) assert.equal(m.batch("particles").count, 0);
      if (i < 29) {
        const rim = !reduce && i < 2 ? 1 : 0;
        assert.equal(stars.count, 2 + rim, "only the featured hit has a two-color star and its short rim");
        const [star, inset] = m.copies("spikes").slice(rim);
        assert.equal(star!.color.getHexString(), "2468ac");
        assert.ok(inset!.size < star!.size && inset!.color.getHexString() !== star!.color.getHexString());
        assert.deepEqual(inset!.world.toArray(), star!.world.toArray());
        stars.getMatrixAt(rim, transform);
        assert.ok(transform.elements[4]! <= -2.4, "the camera-facing star is pushed behind the rival");
        if (reduce) {
          firstSize ??= star!.size;
          assert.equal(star!.size, firstSize, "the reduced-motion star holds still");
          assert.equal(cards.count, 0, "reduced motion has no flying debris");
        }
      }
      guides.draw(m.frame);
      m.particles.kit.flush();
      const codes = cards.geometry.getAttribute("instanceValue");
      const arrows = Array.from({ length: cards.count }, (_, j) => Math.floor(codes.getX(j)))
        .filter((code) => code === 64 + cell("arrow"));
      assert.equal(arrows.length, i === 44 ? 1 : 0, "the world arrow waits for the tumble");
    }
  }
});

test("an off-screen first hit leaves the star for the visible tumble", () => {
  const m = match(), [a, b] = m.game.players.slice(1, 3) as [Player, Player];
  Object.assign(a, { x: 42, z: 16, alive: false, color: "#2468ac" });
  Object.assign(b, { x: -4, z: -30, alive: false, color: "#ac6824" });
  for (const p of [a, b])
    m.game.events.push({ kind: "out", x: p.x, z: p.z, player: p.id, source: 0, text: "" });
  m.draw();
  assert.equal(m.copies("spikes")[1]!.color.getHexString(), "ac6824");
  assert.equal(m.batch("spikes").count, 3);
  m.draw(12);
  assert.ok(jerseys(m, a).length > 0, "the first rival still gets a jersey at the edge");
});

test("the knockout reward starts beside the tumble after the cartwheel reads", () => {
  for (const reduce of [false, true]) {
    const m = match(reduce), a = m.game.players[1]!, b = m.game.players[2]!;
    Object.assign(a, { x: 4, z: 10, alive: false, outBy: "ball" });
    Object.assign(b, { x: -7, z: 4, alive: false, outBy: "ball" });
    for (const p of [a, b])
      m.game.events.push({ kind: "out", x: p.x, z: p.z, player: p.id, source: 0, text: "" });
    const named = (group: string, code: number) => {
      const batch = m.batch(group), values = batch.geometry.getAttribute("instanceValue");
      return m.copies(group).filter((_, i) => Math.floor(values.getX(i)) === code);
    };
    const bolts = () => named("signs", 64 + cell("bolt"));
    const trails = () => named("cards", 2 * 64 + cell("streak"));
    m.draw(36);
    assert.equal(bolts().length, 0);
    assert.equal(trails().length, 0);
    m.draw(9);
    const [large, small] = bolts();
    assert.ok(large && small && large.size > small.size);
    assert.ok(large.world.x < a.x - 2.5 && small.world.x > b.x + 2.5);
    assert.equal(trails().length, reduce ? 0 : 7);
    if (!reduce) assert.ok(trails().every((trail) => Math.abs(trail.world.x - a.x) > 2.5));
  }
});

test("three Lightning hits each light the grass and keep the beam behind the target", () => {
  for (const reduce of [false, true]) {
    const m = match(reduce);
    const rivals = m.game.players.slice(1, 4);
    rivals.forEach((p, i) => Object.assign(p, { x: (i - 1) * 8, z: 5 }));
    strike(m.game, ...rivals);
    m.draw(9);
    const bolts = m.copies("bolts");
    assert.equal(bolts.length, reduce ? 0 : 3);
    assert.equal(m.batch("lights").count, reduce ? 0 : 6);
    assert.ok(reduce || m.batch("hoops").count >= 6);
    for (const b of bolts)
      assert.ok(b.world.z < 2, "the bolt is past the rival away from the camera");
    assert.equal(m.batch("spikes").count, 2, "only one target gets the two-color star");
  }
});

test("danger signs hide while the winner's sight line stays open", () => {
  const m = match(),
    { hero, game, frame, view, particles } = m;
  game.cars.push(car(hero.x + 0.7, hero.z + 3, "truck"), car(hero.x - 8, hero.z - 10, "van"));
  const { x, z } = game.cars[0]!;
  const active = car(hero.x + 6, hero.z + 5, "truck");
  active.warning = 0;
  game.cars.push(active);
  const signs = (finished: boolean) => {
    m.players.draw(frame);
    m.cars.draw(frame);
    particles.draw(frame);
    m.beacons.draw(frame, m.players.actors);
    const copies = m.batch("signs"), codes = copies.geometry.getAttribute("instanceValue");
    const countdown = Array.from({ length: copies.count }, (_, i) => Math.floor(codes.getX(i)) % 64);
    assert.equal(countdown.includes(cell("two")), !finished);
    const red = m.copies("hoops").filter((ring) => ring.color.getHexString() === "ff3426");
    assert.equal(red.length, finished ? 0 : 2, "the red ring and fill disappear");
  };
  signs(false);
  // The cutaway is still active at every stage of the winning jump.
  game.winner = hero.id;
  for (let i = 0; i < 90; i++) {
    frame.elapsed += frame.dt;
    signs(true);
    assert.equal(sight.value.w, 1);
    assert.ok(inSight(view.camera.position, x, ground(x, z), z));
  }
  frame.show = { cup: false, age: 0 };
  signs(true);
  assert.equal(sight.value.w, 0);
  assert.equal(m.batch("truck").count, 0);
});

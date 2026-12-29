import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { athleteDetail, makeAthlete } from "../src/athlete.ts";
import { reactionPose } from "../src/comedy.ts";
import { advanceGait, gait } from "../src/gait.ts";
import type { comicEffects } from "../src/effects.ts";
import { createGame, cupLeader, type Game } from "../src/game.ts";
import { ballsView, footballParts } from "../src/scene/balls.ts";
import { ballLook } from "../src/scene/cast-ball.ts";
import { ACTS, AT, KEYS } from "../src/scene/cast-poses.ts";
import type { Frame } from "../src/scene/frame.ts";
import { moodFor } from "../src/scene/mood.ts";
import type { Particles } from "../src/scene/particles.ts";
import { playersView } from "../src/scene/players.ts";
import { shadowMaterials } from "../src/scene/shadows.ts";
import { count, stage } from "./scene-stage.ts";

/** Only the players and the balls, without their effects. */
function troupe(game: Game = createGame()) {
  const scene = new T.Scene(),
    shadows = shadowMaterials(),
    camera = new T.PerspectiveCamera(50, 1.6, 0.1, 500);
  const comics: ReturnType<typeof comicEffects> = { spawn() {}, kick() {}, kickGrass() {}, reset() {} },
    particles = { burst() {} } as unknown as Particles;
  const players = playersView(scene, shadows, comics, particles),
    balls = ballsView(scene, footballParts(), shadows, particles);
  players.cast(game.players);
  const hero = game.players[0]!;
  camera.position.set(hero.x, 8, hero.z + 14);
  camera.updateMatrixWorld();
  const frustum = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const frame = { game, dt: 1 / 60, elapsed: 0, reduce: false, hero, camera, frustum, mood: moodFor(0), show: null } as unknown as Frame;
  const draw = (change: Partial<Frame> = {}) => {
    Object.assign(frame, change);
    frame.elapsed += frame.dt;
    players.draw(frame);
    balls.draw(frame, players.actors);
    game.events.length = 0;
  };
  const drawn = (name: string) => (scene.getObjectByName(name) as T.InstancedMesh).count;
  /** Where a ball is drawn. */
  const seen = (index: number) => {
    const m = new T.Matrix4();
    (scene.getObjectByName("ballShell") as T.InstancedMesh).getMatrixAt(index, m);
    return new T.Vector3().setFromMatrixPosition(m);
  };
  return { game, hero, players, draw, drawn, seen };
}

test("the coarse athlete has under half the triangles and the same size", () => {
  for (const id of [0, 5]) {
    const { mesh, hull } = makeAthlete(id, "#ff681f", "#132849");
    const { fine, coarse } = mesh.userData;
    assert.equal(mesh.userData.range, fine, "a new athlete shows every detail");
    assert.ok(coarse.count < fine.count * 0.5);
    const index = mesh.geometry.index!,
      positions = mesh.geometry.getAttribute("position"),
      size = [fine, coarse].map(({ start, count }) => {
        const box = new T.Box3(),
          v = new T.Vector3();
        for (let i = start; i < start + count; i++)
          box.expandByPoint(v.fromBufferAttribute(positions, index.getX(i)));
        return box.getSize(new T.Vector3());
      });
    // Hair tips and studs are the only difference.
    assert.ok(size[0]!.distanceTo(size[1]!) < 0.09, String(size[0]!.distanceTo(size[1]!)));
    // Everybody shares one geometry; a mesh sets its own part when it is drawn.
    const drawn = () => ({ ...mesh.geometry.drawRange });
    athleteDetail(mesh, false);
    (mesh.onBeforeRender as () => void)();
    assert.deepEqual(drawn(), coarse);
    athleteDetail(mesh, true);
    (hull.onBeforeRender as () => void)();
    assert.deepEqual(drawn(), fine);
    (mesh.onBeforeShadow as () => void)();
    assert.deepEqual(drawn(), coarse);
  }
});

test("the next round of a cup keeps every athlete; a new kit frees the old one", () => {
  const game = createGame();
  const { scene, players } = stage(game);
  const rigs = players.actors.map((a) => a.root),
    before = count(scene);
  let freed = 0,
    sculpts = 0;
  for (const a of players.actors)
    (a.mesh.material as T.Material).addEventListener("dispose", () => freed++);
  players.actors[0]!.mesh.geometry.addEventListener("dispose", () => sculpts++);
  players.actors[3]!.knockout = { age: 9, burst: true, landed: true, scored: false, kind: "ball" };
  players.cast(createGame(2, game).players);
  assert.deepEqual(
    players.actors.map((a) => a.root),
    rigs,
  );
  assert.equal(players.actors[3]!.knockout, null);
  assert.equal(freed, 0);
  const others = game.players.map((p) => ({ ...p }));
  others[4]!.color = "#123456";
  others[9]!.color = "#654321";
  players.cast(others);
  assert.equal(freed, 2);
  assert.equal(sculpts, 0, "the others still wear the shared sculpt");
  assert.equal(count(scene), before);
  assert.notEqual(players.actors[4]!.root, rigs[4]);
  assert.equal(players.actors[5]!.root, rigs[5]);
});

test("players out of sight cost no pose, and appear again in place", () => {
  const { game, draw, players } = stage();
  const p = game.players[1]!;
  Object.assign(p, { x: 0, z: 104 });
  draw();
  const { root, mesh } = players.actors[1]!;
  assert.equal(root.visible, false);
  const spy = mesh.updateMatrixWorld;
  let updates = 0;
  mesh.updateMatrixWorld = function (force) {
    updates++;
    spy.call(this, force);
  };
  root.updateMatrixWorld(true);
  assert.equal(updates, 0);
  Object.assign(p, { x: 0, z: 40 });
  draw();
  root.updateMatrixWorld(true);
  assert.equal(root.visible, true);
  assert.equal(updates, 1);
  assert.equal(mesh.matrixWorld.elements[14], 40);
});

test("a kick shows in the frame of the press and reaches the ball within 0.07 s", () => {
  const { game, hero, players, draw } = troupe();
  hero.moving = false;
  for (let i = 0; i < 20; i++) draw();
  const { stance } = players.actors[0]!,
    foot = AT.footR;
  assert.ok(Math.abs(stance[foot + 2]!) < 0.15);
  game.events.push({ kind: "kick", player: 0, x: hero.x, z: hero.z, text: "" });
  draw();
  assert.ok(stance[foot + 2]! > 0.35, "the leg is back at once");
  for (let i = 0; i < 4; i++) draw();
  assert.ok(stance[foot + 2]! < -0.7, "and has struck");
  for (let i = 0; i < 40; i++) draw();
  assert.ok(Math.abs(stance[foot + 2]!) < 0.15, "it settles again");
});

test("a sprint is tall, flies between steps and never slides a planted boot", () => {
  const { animate, stance } = makeAthlete(0, "#ff681f", "#132849");
  for (const reverse of [false, true]) {
    const pose = gait(0),
      move = 5.78 / 240;
    let ground = 0,
      flying = 0,
      highest = 0,
      lowest = 0;
    const last = [NaN, NaN];
    for (let i = 0; i < 480; i++) {
      // The player looks along -z; a boot's place on the field is its own plus the way.
      ground += reverse ? move : -move;
      advanceGait(pose, 0, reverse ? move : -move, 0, -1, 1 / 240, true);
      if (i < 120) continue;
      animate(pose.phase, true, 0, pose.direction, pose.strength);
      const planted = [AT.footL, AT.footR].map((foot, j) => {
        const down = stance[foot + 1]! <= 0,
          place = ground + stance[foot + 2]!;
        if (down && !Number.isNaN(last[j]!))
          assert.ok(Math.abs(place - last[j]!) < 0.002, `slid by ${place - last[j]!}`);
        last[j] = down ? place : NaN;
        return down;
      });
      assert.ok(!(planted[0] && planted[1]), "a sprint never stands on both feet");
      if (!planted[0] && !planted[1]) flying++;
      highest = Math.max(highest, stance[AT.footL + 1]!);
      lowest = Math.min(lowest, stance[AT.hip + 1]!);
    }
    assert.ok(flying / 360 > 0.35, `in the air for ${flying / 360}`);
    assert.ok(lowest > -0.13, `the hips stay high: ${lowest}`);
    assert.ok(highest > (reverse ? 0.25 : 0.45));
  }
});

test("a rival's warning holds one leg far behind for all of its half second", () => {
  const { game, players, draw } = troupe();
  const rival = game.players[1]!;
  Object.assign(rival, { x: game.players[0]!.x + 2, z: game.players[0]!.z - 6, moving: false });
  for (let i = 0; i < 5; i++) draw();
  for (let left = 0.5; left > 0; left -= 1 / 60) {
    Object.assign(rival, { windup: left, windupDir: { x: rival.dx, z: rival.dz } });
    draw();
    if (left < 0.36) {
      const pose = players.actors[1]!.stance;
      assert.ok(pose[AT.footR + 1]! > 0.75 && pose[AT.footR + 2]! > 0.5);
      assert.ok(pose[AT.footL + 1]! < 0.01, "the other foot stays planted");
    }
  }
});

test("every knockout ends on the grass or in the sky before the results open", () => {
  for (const kind of ["ball", "trap", "car", "plane"] as const)
    for (const reduced of [false, true]) {
      let top = 0;
      for (let age = 0; age < 1.45; age += 1 / 120) {
        const pose = reactionPose(age, kind, reduced);
        for (const v of Object.values(pose)) assert.ok(Number.isFinite(v));
        assert.ok(pose.height >= 0 && pose.scale >= 0);
        top = Math.max(top, pose.height);
      }
      assert.ok(reactionPose(1.45, kind, reduced).t >= 1, kind);
      assert.ok(reduced ? top < 0.3 : top > 0.4, `${kind} ${top}`);
    }
  const { game, players, draw, drawn } = troupe();
  Object.assign(game.players[2]!, { alive: false, outBy: "ball", x: 2, z: 38 });
  for (let i = 0; i < 60; i++) draw();
  assert.equal(drawn("dizzyStars"), 1);
  for (let i = 0; i < 30; i++) draw();
  assert.equal(players.actors[2]!.root.visible, false);
});

test("the leader wears the crown, and the ceremony hides every marker", () => {
  const { game, hero, draw, drawn } = troupe();
  Object.assign(game.players[3]!, { x: hero.x + 3, z: hero.z - 5 });
  game.round = 2;
  game.players[3]!.score = 9;
  assert.equal(cupLeader(game), 3);
  Object.assign(game.balls[1]!, { holder: null, owner: 1, hot: true, vx: 10 });
  draw();
  assert.equal(drawn("crown"), 1);
  assert.ok(drawn("playerRing") > 0 && drawn("ballDanger") === 1 && drawn("ballTrail") === 1);
  draw({ show: { cup: true, age: 1 } });
  for (const name of ["crown", "playerRing", "ballDanger", "ballTrail"]) assert.equal(drawn(name), 0, name);
});

test("ceremony poses are finite, stand on the ground and hold a trophy", () => {
  const { game, players, draw } = troupe();
  Object.assign(game.players[4]!, { alive: false, outBy: "car" });
  for (let i = 0; i < 100; i++) draw();
  const a = players.actors[4]!,
    v = new T.Vector3();
  for (const calm of [false, true])
    for (const name of ACTS)
      for (let t = 0; t < 4; t += 0.31) {
        a.stand(3, 1, -2, 0.5);
        a.act(name, t, calm);
        a.root.updateMatrixWorld(true);
        assert.ok(a.root.visible);
        assert.ok(a.mesh.skeleton.bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)));
        a.grip(v);
        assert.ok(v.distanceTo(new T.Vector3(3, 2.2, -2)) < 2);
        if (name === "trophy" && t > 1) assert.ok(v.y > 2.9, `over the head: ${v.y}`);
      }
  assert.ok(KEYS.trophy.every(Number.isFinite));
});

test("a ball's look fits exactly in the one number that the shader reads", () => {
  const seen = new Set<number>();
  for (const hex of ["#000000", "#ffffff", "#ff681f", "#14233d"])
    for (const electric of [false, true])
      for (const hot of [false, true]) {
        const look = ballLook(new T.Color(hex), electric, hot);
        assert.equal(Math.fround(look), look);
        assert.deepEqual([look % 2, Math.floor(look / 2) % 2, Math.floor(look / 4) % 2], [1, +electric, +hot]);
        seen.add(look);
      }
  assert.equal(seen.size, 16);
});

test("a won ball rolls to the moving boot, and a kick on the way leaves at once", () => {
  for (const [id, distance, reduce] of [[0, 1.9, false], [0, 1.9, true], [3, 1.9, false], [0, 30, false]] as const) {
    const { game, players, draw, seen } = troupe();
    const p = game.players[id]!,
      ball = game.balls[0]!;
    for (const q of game.players) q.ball = null;
    for (const b of game.balls) if (b !== ball) Object.assign(b, { holder: null, owner: null, x: 80, z: 80 });
    Object.assign(p, { x: 0, z: 20, dx: 0, dz: -1, moving: true });
    Object.assign(ball, { holder: null, owner: null, hot: false, vx: 0, vz: 0, x: 0.3, z: 20 - distance });
    draw({ reduce });
    const lay = seen(0);
    p.ball = 0;
    Object.assign(ball, { holder: id, owner: id });
    let last = lay.distanceTo(seen(0)),
      before = distance > 3 ? null : lay,
      most = 0;
    for (let i = 0; i < 8; i++) {
      p.z -= 5.78 / 60;
      draw({ reduce });
      const now = seen(0);
      if (before) most = Math.max(most, now.distanceTo(before));
      before = now;
      last = Math.hypot(now.x - p.x, now.z - p.z);
      if (i === 0 && distance < 3) assert.ok(now.distanceTo(lay) < 0.8, "no jump in the frame of the pickup");
      if (i === 0) assert.ok(last < 4.5, "a recalled ball comes in from nearby");
    }
    assert.ok(most < 0.8, `largest step ${most}`);
    assert.ok(last < 1.2, `at the boot after 0.13 s: ${last}`);
    assert.ok(players.actors[id]!.root.visible);
  }
  // The same shot, once from a settled dribble and once in the middle of a pickup.
  const shot = (wait: number) => {
    const { game, hero, draw, seen } = troupe();
    const ball = game.balls[0]!;
    Object.assign(hero, { x: 0, z: 20, dx: 0, dz: -1, moving: false, ball: null });
    Object.assign(ball, { holder: null, owner: null, hot: false, vx: 0, vz: 0, x: -1.4, z: 21 });
    draw();
    hero.ball = 0;
    Object.assign(ball, { holder: 0, owner: 0 });
    for (let i = 0; i < wait; i++) draw();
    hero.ball = null;
    Object.assign(ball, { holder: null, hot: true, x: 0, z: 18.6, vz: -20 });
    draw();
    return seen(0);
  };
  assert.ok(shot(2).distanceTo(shot(40)) < 0.02, "a kick never waits for the ball");
});

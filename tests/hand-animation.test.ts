import test from "node:test";
import assert from "node:assert/strict";
import {
  Group, Mesh, MeshBasicMaterial, PerspectiveCamera, SphereGeometry, Vector3, type InstancedMesh,
} from "three";
import { makeAthlete } from "../src/athlete.ts";
import { handShots } from "../src/hand-shots.ts";
import { createGame, usePower } from "../src/game.ts";
import { actionKit } from "../src/scene/action-kit.ts";

test("both beam origins follow the animated palms through turns and size changes", () => {
  const rig = makeAthlete(0, "#ff681f", "#102030");
  const tips = [new Vector3(), new Vector3()];
  for (const scale of [0.65, 1, 1.65]) {
    rig.body.position.set(12, 1, -6);
    rig.body.rotation.y = 1.7;
    rig.body.scale.setScalar(scale);
    rig.animate(1.45, true, 0, false);
    rig.raiseHands(1, tips);
    const [left, right] = tips.map((v) => rig.body.worldToLocal(v.clone()));
    assert.ok(left.x < -0.36 && right.x > 0.36);
    for (const p of [left, right]) {
      assert.ok(p.z < -0.55);
      assert.ok(p.y > 1.2 && p.y < 1.9);
    }
  }
});

test("hand effects clear on expiry and reuse one draw for the five balls", () => {
  const root = new Group();
  let created = 0;
  const draw = handShots(root, () => {
    created++;
    return new Group().add(new Mesh(new SphereGeometry(0.2), new MeshBasicMaterial())) as Group;
  });
  const camera = new PerspectiveCamera();
  const game = createGame();
  const hero = game.players[0];
  hero.energy = 24;
  Object.assign(game.players[1], { x: hero.x, z: hero.z - 10 });
  const actors = [0, 1].map((i) => makeAthlete(i, "#ff681f", "#102030"));
  const models = root.children.length;
  const shown = (name: string) => (root.getObjectByName(name) as InstancedMesh).count;
  for (const reduced of [true, false]) {
    const show = () => {
      draw(game, actors, camera, reduced);
      actionKit(root).flush();
    };
    assert.ok(usePower(game, "laser"));
    show();
    assert.ok(shown("lights") >= 5, "two beams, two palms and the hit");
    assert.equal(shown("miniBalls"), 0);
    game.beams = [];
    assert.ok(usePower(game, "mini"));
    show();
    assert.equal(shown("miniBalls"), 5);
    // Trails are motion: none of them with reduced motion.
    assert.equal(shown("cards") > 0, !reduced);
    game.minis = [];
    show();
    assert.equal(shown("miniBalls") + shown("lights") + shown("cards"), 0);
  }
  assert.equal(created, 1);
  assert.equal(root.children.length, models);
});

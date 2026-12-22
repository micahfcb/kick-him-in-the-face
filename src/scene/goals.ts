import * as T from "three";
import { ground } from "../field.ts";
import { GOAL_RADIUS } from "../game.ts";
import { actionKit, cell } from "./action-kit.ts";
import { sculpt, soft } from "./action-model.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import { swatch } from "./parts.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { toon, unlit } from "./toon.ts";

const WIDE = 4.4,
  HIGH = 3.8,
  FRONT = 2.5,
  BACK = 4.8,
  LOW = 3,
  /** Seconds of shelter after the first player enters. */
  CLOCK = 11;
const CYAN = "#35e0f2",
  PALE = "#c9fbff",
  AMBER = "#ffb52b";

/** Each point stays as high above the turf as it is above the goal's middle. */
const STAND = "world.y += turfHeight(world.xz) - turfHeight(instanceMatrix[3].xz);";

function frameGeometry() {
  const m = sculpt();
  const post = (a: T.Vector3Tuple, b: T.Vector3Tuple, r: number, color: string) => {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      turn = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize()),
      );
    m.add(new T.CylinderGeometry(r, r, from.distanceTo(to), 10, 4, true), color, {
      at: from.add(to).multiplyScalar(0.5).toArray(),
      turn: [turn.x, turn.y, turn.z],
      gloss: 0.65,
    });
  };
  for (const x of [-WIDE, WIDE]) {
    post([x, -0.2, FRONT], [x, HIGH, FRONT], 0.17, "#ffffff");
    post([x, -0.2, BACK], [x, LOW, BACK], 0.08, "#d8eef4");
    post([x, HIGH, FRONT], [x, LOW, BACK], 0.08, "#d8eef4");
    // Round corners, padded feet and a cyan band: this one is for shelter.
    m.add(new T.SphereGeometry(0.23, 10, 8), "#ffffff", { at: [x, HIGH, FRONT], gloss: 0.7 });
    m.add(soft(0.62, 0.7, 0.62, 0.2, 2), "#24cde2", { at: [x, 0.3, FRONT], gloss: 0.5 });
    m.add(new T.CylinderGeometry(0.2, 0.2, 0.36, 10, 1, true), "#24cde2", { at: [x, 2.7, FRONT], gloss: 0.6 });
  }
  post([-WIDE, HIGH, FRONT], [WIDE, HIGH, FRONT], 0.17, "#ffffff");
  post([-WIDE, LOW, BACK], [WIDE, LOW, BACK], 0.08, "#d8eef4");
  for (const x of [-2.2, 0, 2.2])
    m.add(new T.CylinderGeometry(0.2, 0.2, 0.5, 10, 1, true), "#24cde2", { at: [x, HIGH, FRONT], turn: [0, 0, Math.PI / 2], gloss: 0.6 });
  return m.build();
}

/** Four panels that hang in a soft curve. The mesh itself is drawn per pixel. */
function netGeometry() {
  const points: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  const panel = (a: T.Vector3Tuple, b: T.Vector3Tuple, c: T.Vector3Tuple, d: T.Vector3Tuple, out: T.Vector3Tuple) => {
    const across = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      down = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const N = 6,
      start = points.length / 3;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          v = j / N,
          sag = 0.38 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
        for (let k = 0; k < 3; k++) {
          const top = a[k]! + (b[k]! - a[k]!) * u,
            low = d[k]! + (c[k]! - d[k]!) * u;
          points.push(top + (low - top) * v + out[k]! * sag);
        }
        uvs.push(u * across, v * down);
        if (i < N && j < N) {
          const q = start + j * (N + 1) + i;
          index.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1);
        }
      }
  };
  const [w, f, b] = [WIDE, FRONT, BACK];
  panel([-w, LOW, b], [w, LOW, b], [w, 0, b], [-w, 0, b], [0, 0, 1]);
  panel([-w, HIGH, f], [w, HIGH, f], [w, LOW, b], [-w, LOW, b], [0, -0.6, 0]);
  for (const x of [-w, w])
    panel([x, HIGH, f], [x, LOW, b], [x, 0, b], [x, 0, f], [Math.sign(x), 0, 0]);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The safe goals: cyan light that says "come in", and a ring that runs out. */
export function goalsView(scene: T.Scene, shadows: ShadowMaterials) {
  const kit = actionKit(scene);
  const frames = new Batch(
    scene,
    frameGeometry(),
    toon({ vertexColors: true, gloss: 0.6, hooks: { place: STAND } }),
    3,
    { name: "goalPosts" },
  );
  frames.mesh.castShadow = frames.mesh.receiveShadow = true;
  frames.mesh.customDepthMaterial = shadows.batched;
  const nets = new Batch(
    scene,
    netGeometry(),
    unlit({
      transparent: true,
      side: T.DoubleSide,
      color: "#f4fdff",
      hooks: {
        vertexHead: "varying vec2 vMesh;",
        vertex: "vMesh = uv * 2.4;",
        place: `${STAND} world.xyz += swayAt(world.xyz, 0.05);`,
        surfaceHead: "varying vec2 vMesh;",
        // Knots fade to an even veil before they are finer than a pixel.
        surface: /* glsl */ `
          vec2 width = fwidth(vMesh);
          vec2 cord = abs(fract(vMesh) - 0.5);
          vec2 line = 1.0 - smoothstep(vec2(0.07), vec2(0.07) + width, cord);
          float fine = clamp(max(width.x, width.y) * 1.3, 0.0, 1.0);
          alpha = mix(max(line.x, line.y) * 0.85, 0.26, fine);`,
      },
    }),
    3,
    { name: "goalNet", renderOrder: 0.5 },
  );
  /** A low curtain of light around the safe circle. */
  const curtains = new Batch(
    scene,
    new T.CylinderGeometry(GOAL_RADIUS, GOAL_RADIUS, 1, 48, 1, true).translate(0, 0.5, 0),
    unlit({
      transparent: true,
      depthWrite: false,
      glows: 0.3,
      side: T.DoubleSide,
      valueIsOpacity: true,
      hooks: {
        vertexHead: "varying vec2 vUpward;",
        vertex: "vUpward = vec2(uv.x * 6.2831853, uv.y);",
        place: STAND,
        surfaceHead: "varying vec2 vUpward;",
        surface: /* glsl */ `
          float up = 1.0 - vUpward.y;
          alpha *= up * up * (0.7 + 0.3 * sin(vUpward.x * 16.0));`,
      },
    }),
    3,
    { name: "safeCurtain", renderOrder: 0.6, values: true },
  );
  const visuals = Array.from({ length: 3 }, () => ({ x: NaN, z: NaN, shown: false }));
  const matrix = new T.Matrix4(),
    spot = new T.Object3D();
  const shield = cell("power-shield");

  /** Goals rarely move, so their models are placed only when one does. */
  function place() {
    frames.begin();
    nets.begin();
    for (const { x, z, shown } of visuals) {
      if (!shown) continue;
      matrix.makeRotationY(Math.atan2(x, z)).setPosition(x, ground(x, z), z);
      frames.add(matrix);
      nets.add(matrix);
    }
    frames.end();
    nets.end();
  }

  return {
    draw({ game, hero, elapsed, reduce, show }: Frame) {
      let moved = false;
      curtains.begin();
      for (let i = 0; i < visuals.length; i++) {
        const v = visuals[i]!,
          goal = game.goals[i],
          shown = !!goal && !show;
        if (shown !== v.shown) moved = true;
        v.shown = shown;
        if (!goal || !shown) continue;
        if (goal.x !== v.x || goal.z !== v.z) {
          moved = true;
          v.x = goal.x;
          v.z = goal.z;
        }
        const { x, z, remaining } = goal,
          far = Math.hypot(x - hero.x, z - hero.z),
          inside = far <= GOAL_RADIUS,
          counting = remaining > 0,
          ending = counting && remaining < 3,
          turn = Math.atan2(x, z);
        const breath = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * (ending ? 6 : 2));
        const color = swatch(ending ? AMBER : CYAN);
        spot.position.set(x, ground(x, z) + 0.03, z);
        spot.scale.set(1, 1.7 + breath * 0.25, 1);
        spot.updateMatrix();
        curtains.add(spot.matrix, color, inside ? 0.4 : 0.8);
        kit.hoops.ring(x, z, GOAL_RADIUS, GOAL_RADIUS, color, inside ? 0.22 : 0.42, 1, 0, 0.04);
        if (counting) {
          // The clock: the bright part runs out, a pale track stays behind.
          kit.hoops.ring(x, z, GOAL_RADIUS + 0.2, 0.9, swatch("#0d5a70"), 0.75, 1, 0, 0.06);
          kit.hoops.ring(x, z, GOAL_RADIUS + 0.26, 1, swatch(ending ? AMBER : PALE), 1, remaining / CLOCK, turn + Math.PI, 0.075);
        } else {
          kit.hoops.ring(x, z, GOAL_RADIUS + 0.1, 0.62, swatch(PALE), 1);
          kit.hoops.ring(x, z, GOAL_RADIUS + 1.1 + breath * 0.4, 0.42, color, 0.95, 1, reduce ? 0 : elapsed * 0.25, 0.07, true);
        }
        if (inside) continue;
        // A pillar of light and a shield can be found from the other side of the pitch.
        const y = ground(x, z);
        kit.lights.column(x, y, z, 5, 17, color, 0.3);
        kit.cards.face(shield, x, y + 5.1 + breath * 0.25, z, T.MathUtils.clamp(far * 0.055, 1.7, 3.6));
      }
      curtains.end();
      if (moved) place();
    },
  };
}

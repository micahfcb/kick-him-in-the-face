import * as T from "three";
import { makeAircraft } from "./vehicles.ts";
import { LASER_RADIUS, type Game } from "./game.ts";
import { ground } from "./field.ts";
import { actionKit, cell } from "./scene/action-kit.ts";
import { propInk, propMaterial, sculpt } from "./scene/action-model.ts";
import { Batch } from "./scene/batch.ts";
import { swatch } from "./scene/parts.ts";
import { rigValue, vehicleInk, vehicleMaterial } from "./scene/vehicle-rig.ts";

/** The beam burns for the last part of the warning. */
export const BURN = 0.45;
const RED = "#ff3426",
  AMBER = "#ffb52b",
  RAY = "#ff3f6e";
/** The ray lamp hangs this far below the middle of the aeroplane. */
const LAMP = 1.35;

/** A falling trap: a round bomb with fins and a red lamp. */
function bombGeometry() {
  const m = sculpt();
  m.add(new T.SphereGeometry(0.42, 12, 8), "#39465c", { gloss: 0.7 });
  m.add(new T.SphereGeometry(0.24, 10, 6), "#ff5a3c", { at: [0, -0.3, 0], kind: "lamp" });
  for (const a of [0, Math.PI / 2])
    m.add(new T.BoxGeometry(0.9, 0.36, 0.08), "#ffb52b", { at: [0, 0.42, 0], turn: [0, a, 0], hard: true });
  return m.build();
}

/** Aircraft, falling traps and the ray. The target circle is fixed on the
 * ground from the first moment; a second ring closes in on it as a clock. */
export function aerialVisuals(scene: T.Scene, _shadowMaterial?: T.Material) {
  const kit = actionKit(scene);
  const ink = vehicleInk();
  const planes = new Batch(scene, makeAircraft(), vehicleMaterial(), 2, { name: "plane", values: true }),
    lines = new Batch(scene, planes.mesh.geometry.clone(), ink, 2, { name: "planeInk", renderOrder: 1, values: true });
  planes.mesh.castShadow = true;
  planes.mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  const bombs = new Batch(scene, bombGeometry(), propMaterial(), 6, { name: "bomb", outline: propInk() });
  const spot = new T.Object3D(),
    from = new T.Vector3(),
    to = new T.Vector3();
  spot.rotation.order = "YXZ";
  const chevron = cell("chevron"),
    bang = cell("bang"),
    streak = cell("streak"),
    lane = cell("lane");

  function ray(s: Game["shots"][number], elapsed: number, reduce: boolean) {
    const x = s.tx,
      z = s.tz,
      y = ground(x, z);
    const share = T.MathUtils.clamp((s.remaining - BURN) / Math.max(0.01, s.duration - BURN), 0, 1);
    const active = s.remaining <= BURN;
    const beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 9);
    const red = swatch(RED);
    from.set(s.x, s.y - LAMP, s.z);
    to.set(x, y + 0.1, z);
    if (active) {
      const heat = Math.min(1, (BURN - s.remaining) * 14) * (0.92 + beat * 0.08);
      // A solid red body with a hot core: the ray must look dangerous on snow too.
      const dx = to.x - from.x,
        dy = to.y - from.y,
        dz = to.z - from.z;
      kit.cards.along(lane, from.x + dx / 2, from.y + dy / 2, from.z + dz / 2, dx, dy, dz, 3 * heat, red, 0.8);
      if (reduce) {
        kit.hoops.ring(x, z, LASER_RADIUS, LASER_RADIUS, red, 0.5);
        kit.hoops.ring(x, z, LASER_RADIUS + 0.1, 0.6, red, 1);
        return;
      }
      kit.lights.beam(from, to, 1.7 * heat, swatch(RAY), 0.8);
      kit.lights.pool(x, y + 0.14, z, LASER_RADIUS * 2.9, swatch("#ff1f4a"), 0.45 * heat);
      kit.lights.glow(x, y + 1, z, 4.5 * heat, swatch(RAY), 0.6, 0.5);
      kit.hoops.ring(x, z, LASER_RADIUS, LASER_RADIUS, red, 0.5);
      kit.hoops.ring(x, z, LASER_RADIUS + 0.1, 0.6, red, 1);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + elapsed * 5,
          r = LASER_RADIUS * (0.35 + 0.55 * ((i * 0.37 + elapsed * 3) % 1));
        kit.cards.along(streak, x + Math.cos(a) * r, y + 1.1, z + Math.sin(a) * r, 0, 1.6, 0, 0.3, swatch("#ffe1e6"), 0.9);
      }
      return;
    }
    kit.lights.beam(from, to, 0.7 + (1 - share) * 0.4, swatch(RAY), 0.7, false);
    kit.hoops.ring(x, z, LASER_RADIUS, LASER_RADIUS, red, 0.24 + (1 - share) * 0.16);
    kit.hoops.ring(x, z, LASER_RADIUS + beat * 0.12, 0.42, red, 1);
    // The clock: this ring meets the circle at the moment the ray strikes.
    kit.hoops.ring(x, z, LASER_RADIUS + share * 7, 0.34, swatch("#fff0d0"), 1, 1, 0, 0.085);
    const step = reduce ? 0 : (elapsed * 1.6) % 1;
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2 + Math.PI / 4,
        r = LASER_RADIUS + 2.3 - step * 0.9,
        cx = x + Math.sin(a) * r,
        cz = z + Math.cos(a) * r;
      kit.cards.lie(chevron, cx, ground(cx, cz) + 0.08, cz, 1.7, 1.2, a, red, 1);
    }
    kit.signs.face(bang, x, y + 2.6, z, 1.5 + beat * 0.15);
  }

  return {
    draw(game: Game, elapsed: number, reduce: boolean) {
      const over = game.winner !== null;
      planes.begin();
      lines.begin();
      bombs.begin();
      for (const f of game.flights) {
        const hunting = game.shots.some((s) => s.kind === "laser");
        spot.position.set(f.x, f.y + (reduce ? 0 : Math.sin(elapsed * 1.7) * 0.25), f.z);
        spot.rotation.set(0, Math.atan2(-f.dx, -f.dz), reduce ? 0 : Math.sin(elapsed * 0.9) * 0.09);
        spot.updateMatrix();
        const value = rigValue(0, 0, hunting ? 1 : 0);
        planes.add(spot.matrix, undefined, value);
        lines.add(spot.matrix, undefined, value);
        // Its shadow lies straight below, whatever the height of the sun.
        const dark = swatch("#0c2a26");
        kit.hoops.ring(f.x, f.z, 3.4, 3.4, dark, 0.42, 1, 0, 0.05);
        if (!over)
          kit.lights.glow(f.x, spot.position.y - LAMP, f.z, hunting ? 4.5 : 2.6, swatch(hunting ? RED : AMBER), 0.75, 0.4);
      }
      if (!over)
        for (const s of game.shots) {
          if (s.kind === "laser") {
            ray(s, elapsed, reduce);
            continue;
          }
          const share = T.MathUtils.clamp(s.remaining / Math.max(0.001, s.duration), 0, 1);
          spot.position.set(s.x, ground(s.x, s.z) + s.y + 0.3, s.z);
          spot.rotation.set(reduce ? 0 : Math.sin(elapsed * 6) * 0.3, reduce ? 0 : elapsed * 4, 0);
          spot.updateMatrix();
          bombs.add(spot.matrix);
          kit.hoops.ring(s.tx, s.tz, 1.45, 1.45, swatch(AMBER), 0.3);
          kit.hoops.ring(s.tx, s.tz, 1.45 + share * 2.4, 0.22, swatch(AMBER), 1);
        }
      planes.end();
      lines.end();
      bombs.end();
    },
    /** The rest is in the scene. */
    dispose() {
      ink.dispose();
    },
  };
}

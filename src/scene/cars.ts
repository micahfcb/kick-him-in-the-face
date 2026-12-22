import * as T from "three";
import { ground } from "../field.ts";
import type { Car } from "../game.ts";
import { VEHICLE_PAINT, WHEEL_RADIUS } from "../vehicles.ts";
import { actionKit, cell } from "./action-kit.ts";
import { COUNTDOWN } from "./action-atlas.ts";
import { clearCoat, sculpt } from "./action-model.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import { swatch, white } from "./parts.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { toon } from "./toon.ts";
import {
  inSight,
  openSight,
  rigValue,
  vehicleGeometry,
  vehicleInk,
  vehicleMaterial,
  type Variant,
} from "./vehicle-rig.ts";

const AMBER = "#ffb01f",
  RED = "#ff3426",
  ICE = "#8fe4ff",
  TRACKS = 44;
/** Height of the sign above each vehicle. */
const TOP: Record<Variant, number> = { sport: 3.1, van: 3.5, truck: 3.4 };

/** Rough blocks of ice around a vehicle. */
function iceGeometry() {
  const m = sculpt();
  for (const [x, z, r, h, lean, turn] of [
    [-0.85, -1.5, 0.62, 1.5, 0.22, 0.4],
    [0.95, -1.2, 0.7, 1.9, -0.2, 1.1],
    [-1.05, 0.2, 0.66, 2.2, 0.24, 0.2],
    [0.98, 0.7, 0.6, 1.5, -0.26, 0.7],
    [-0.75, 1.6, 0.7, 1.6, 0.14, 1.4],
    [0.6, 1.8, 0.58, 1.2, -0.16, 0.3],
    [0.05, -2.1, 0.55, 1.1, 0, 0.9],
  ] as const)
    m.add(new T.CylinderGeometry(r * 0.42, r, h, 5).translate(0, h / 2, 0), "#bdeeff", {
      at: [x, -0.1, z],
      turn: [0, turn, lean],
      hard: true,
      gloss: 0.95,
    });
  return m.build();
}

/** The state that a car keeps on screen while it is in the match. */
type Rig = {
  paint: T.Color;
  variant: Variant;
  /** Where it was drawn last. */
  x: number;
  z: number;
  turn: number;
  roll: number;
  speed: number;
  /** Springs under the body. */
  lift: number;
  bounce: number;
  bump: number;
  /** Length of the running countdown, and the alarm that follows the state. */
  full: number;
  alarm: number;
  road: number;
};

/** Vehicles that fire traps. Amber waits and counts down with a shrinking ring,
 * red hunts with angry eyes and arrows on the ground, and ice stands in blocks. */
export function carsView(
  scene: T.Scene,
  shadows: ShadowMaterials,
  particles: Particles,
) {
  const kit = actionKit(scene);
  const paint = vehicleMaterial(),
    ink = vehicleInk();
  const models = {} as Record<Variant, { body: Batch; line: Batch }>;
  for (const variant of ["sport", "truck", "van"] as const) {
    const geometry = vehicleGeometry(variant);
    const line = new Batch(scene, geometry.clone(), ink, 4, { name: `${variant}Ink`, renderOrder: 1, values: true });
    const body = new Batch(scene, geometry, paint, 4, { name: variant, values: true });
    body.mesh.castShadow = body.mesh.receiveShadow = true;
    body.mesh.customDepthMaterial = shadows.batched;
    models[variant] = { body, line };
  }
  const blocks = new Batch(
    scene,
    iceGeometry(),
    clearCoat(toon({ vertexColors: true, gloss: 0.95, rim: 1.6 }), 0.72),
    4,
    { name: "iceBlocks", renderOrder: 3 },
  );
  const rigs = new Map<Car, Rig>();
  // Tire marks fade in place, oldest first.
  const tracks = Array.from({ length: TRACKS }, () => ({ x: 0, y: 0, z: 0, turn: 0, age: 9 }));
  let nextTrack = 0,
    arrivals = 0;
  const spot = new T.Object3D();
  spot.rotation.order = "YXZ";
  const digit = COUNTDOWN,
    bang = cell("bang"),
    flake = cell("flake"),
    chevron = cell("chevron"),
    tread = cell("tread");
  const plain = new T.Color(white);

  function follow(car: Car, dt: number, reduce: boolean): Rig {
    let rig = rigs.get(car);
    if (!rig) {
      rig = {
        paint: swatch(VEHICLE_PAINT[arrivals++ % VEHICLE_PAINT.length]!).clone(),
        variant: car.variant ?? "sport",
        x: car.x,
        z: car.z,
        turn: Math.atan2(-car.dx, -car.dz),
        roll: 0,
        speed: 0,
        lift: 0,
        bounce: 0,
        bump: 0,
        full: car.warning,
        alarm: 0,
        road: 0,
      };
      rigs.set(car, rig);
    }
    const travel = Math.hypot(car.x - rig.x, car.z - rig.z);
    rig.x = car.x;
    rig.z = car.z;
    rig.turn = Math.atan2(-car.dx, -car.dz);
    rig.full = car.warning <= 0 ? 0 : Math.max(rig.full, car.warning);
    if (dt <= 0) return rig;
    const step = Math.min(dt, 0.05);
    const speed = Math.min(20, travel / dt);
    rig.alarm += ((car.warning > 0 ? 0 : 1) - rig.alarm) * (1 - Math.exp(-step * 9));
    if (reduce) {
      rig.speed = speed;
      rig.lift = rig.bounce = 0;
      return rig;
    }
    // One fifth of a turn looks like the start again, so the count stays small.
    rig.roll = (rig.roll + (travel / WHEEL_RADIUS[rig.variant]) * (5 / (Math.PI * 2))) % 1;
    rig.bounce += ((speed - rig.speed) * 0.35 - rig.lift * 190 - rig.bounce * 9) * step;
    rig.speed += (speed - rig.speed) * (1 - Math.exp(-step * 8));
    rig.bump -= travel;
    if (rig.bump < 0) {
      rig.bump = 1.6 + Math.random() * 1.8;
      rig.bounce += 0.35 + rig.speed * 0.06;
    }
    rig.lift = T.MathUtils.clamp(rig.lift + rig.bounce * step, -0.09, 0.3);
    rig.road += travel;
    return rig;
  }

  function leaveTracks(rig: Rig, car: Car) {
    if (rig.road < 0.95 || rig.speed < 1.5) return;
    rig.road = 0;
    const x = car.x - car.dx * 1.2,
      z = car.z - car.dz * 1.2;
    const mark = tracks[nextTrack++ % TRACKS]!;
    Object.assign(mark, { x, y: ground(x, z) + 0.045, z, turn: rig.turn, age: 0 });
    particles.puffs(x - car.dx * 0.9, z - car.dz * 0.9, "#d9d3b4", 1, 0.55 + rig.speed * 0.03, 1.2, 0.5);
  }

  /** Everything on and above the ground that tells what a vehicle will do. */
  function warn(car: Car, rig: Rig, y: number, { game, hero, camera, elapsed, reduce }: Frame) {
    const frozen = game.ice > 0,
      far = Math.hypot(car.x - hero.x, car.z - hero.z),
      // The same size on screen at every distance, also right before the lens.
      near = Math.hypot(car.x - camera.position.x, y + 3 - camera.position.y, car.z - camera.position.z),
      size = T.MathUtils.clamp(near * 0.045, 0.62, 3.4),
      top = y + TOP[rig.variant] + size * 0.4;
    // The sign of a cut-away vehicle would float beside the player's head.
    const hidden = inSight(camera.position, car.x, y, car.z);
    const sign = (picture: number, scale = 1) => {
      if (!hidden) kit.signs.face(picture, car.x, top, car.z, size * scale);
    };
    if (frozen) {
      kit.hoops.ring(car.x, car.z, 2.5, 0.3, swatch(ICE), 0.9);
      sign(flake);
      return;
    }
    if (car.warning > 0) {
      const share = car.warning / Math.max(0.01, rig.full),
        beat = 1 - (car.warning % 1);
      kit.hoops.ring(car.x, car.z, 2.5, 2.5, swatch(AMBER), 0.2);
      kit.hoops.ring(car.x, car.z, 2.5, 0.16, swatch(AMBER), 0.55);
      kit.hoops.ring(car.x, car.z, 2.56, 0.46, swatch("#ffd23e"), 1, share, rig.turn, 0.085);
      sign(
        digit[Math.min(6, Math.ceil(car.warning)) - 1]!,
        reduce ? 1 : 1 + 0.35 * Math.max(0, 1 - beat * 4),
      );
      return;
    }
    const beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 9);
    kit.hoops.ring(car.x, car.z, 2.35, 2.35, swatch(RED), 0.26);
    kit.hoops.ring(car.x, car.z, 2.35 + beat * 0.2, 0.36, swatch(RED), 1);
    const flow = reduce ? 0 : (elapsed * 1.7) % 1;
    for (let j = 0; j < 5; j++) {
      const step = j + flow,
        ahead = 3.1 + step * 1.55,
        x = car.x + car.dx * ahead,
        z = car.z + car.dz * ahead;
      const show = Math.min(1, step * 2.5, (5 - step) * 0.6);
      kit.cards.lie(chevron, x, ground(x, z) + 0.07, z, 2.3 - step * 0.16, 1.5, rig.turn, swatch(RED), show);
    }
    sign(bang, 1.05 + beat * 0.12);
    if (far < 40) kit.lights.glow(car.x, y + TOP[rig.variant] - 0.9, car.z, 2.2, swatch(RED), 0.35 + beat * 0.4, 0.6);
  }

  return {
    rigs: rigs as ReadonlyMap<Car, Rig>,
    reset() {
      rigs.clear();
      arrivals = 0;
      for (const t of tracks) t.age = 9;
    },
    draw(frame: Frame) {
      const { game, dt, reduce } = frame;
      openSight(frame);
      for (const car of rigs.keys()) if (!game.cars.includes(car)) rigs.delete(car);
      for (const { body, line } of Object.values(models)) {
        body.begin();
        line.begin();
      }
      blocks.begin();
      const frozen = game.ice > 0;
      // The results have the pitch for themselves.
      if (!frame.show)
        for (const car of game.cars) {
          const rig = follow(car, frozen ? 0 : dt, reduce);
          // Match the rolling ground under the front and rear axles.
          const { x, z, dx, dz } = car;
          const pitch = Math.atan((ground(x + dx * 1.2, z + dz * 1.2) - ground(x - dx * 1.2, z - dz * 1.2)) / 2.4);
          const lean = Math.atan(ground(x - dz, z + dx) - ground(x + dz, z - dx)) * 0.5;
          const y = ground(x, z);
          // Hop on the spot while the countdown runs, higher toward its end.
          const waiting = car.warning > 0 && !frozen && !reduce;
          const share = waiting ? car.warning / Math.max(0.01, rig.full) : 1;
          const hop = waiting ? Math.abs(Math.sin(car.warning * Math.PI * 2)) * (0.1 + 0.26 * (1 - share)) : 0;
          spot.position.set(x, y + hop * 0.6, z);
          spot.rotation.set(
            pitch + (reduce ? 0 : T.MathUtils.clamp(-rig.bounce * 0.03, -0.05, 0.05)),
            rig.turn,
            lean + (waiting ? Math.sin(car.warning * Math.PI * 4) * 0.035 : 0),
          );
          spot.scale.set(1, 1, 1);
          spot.updateMatrix();
          const value = rigValue(rig.roll, rig.lift + hop * 0.4, frozen ? 2 : rig.alarm);
          const { body, line } = models[rig.variant];
          body.add(spot.matrix, rig.paint, value);
          line.add(spot.matrix, undefined, value);
          if (frozen) blocks.add(spot.matrix);
          else if (dt > 0 && car.warning <= 0) leaveTracks(rig, car);
          warn(car, rig, y, frame);
        }
      for (const { body, line } of Object.values(models)) {
        body.end();
        line.end();
      }
      blocks.end();
      for (const t of tracks) {
        if (t.age > 3) continue;
        t.age += dt;
        kit.cards.lie(tread, t.x, t.y, t.z, 2.7, 1.05, t.turn, plain, 0.5 * (1 - t.age / 3));
      }
    },
    dispose() {
      ink.dispose();
    },
  };
}

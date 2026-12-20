import * as T from "three";
import { makeAircraft } from "./vehicles.ts";
import { LASER_RADIUS, type Game } from "./game.ts";
import { ground } from "./field.ts";

/** Pool aircraft and incoming projectiles; never allocate objects during steady flight. */
export function aerialVisuals(scene: T.Scene) {
  const aircraft: T.Group[] = [],
    shots: T.Group[] = [];
  const up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3();
  const planeShadow = new T.MeshBasicMaterial({
    color: "#152e35",
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const shadows: T.Mesh[] = [];
  const shot = () => {
    const group = new T.Group();
    const trap = new T.Mesh(
      new T.SphereGeometry(0.32, 12, 8),
      new T.MeshStandardMaterial({
        color: "#f25e35",
        metalness: 0.65,
        roughness: 0.25,
      }),
    );
    trap.name = "trap";
    group.add(trap);
    const warning = new T.Mesh(
      new T.RingGeometry(0.9, 1, 64),
      new T.MeshBasicMaterial({
        color: "#ff6949",
        transparent: true,
        opacity: 0.8,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    warning.rotation.x = -Math.PI / 2;
    warning.name = "warning";
    group.add(warning);
    const fill = new T.Mesh(
      new T.CircleGeometry(1, 48),
      new T.MeshBasicMaterial({
        color: "#ff6043",
        transparent: true,
        opacity: 0.12,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    fill.rotation.x = -Math.PI / 2;
    fill.name = "fill";
    group.add(fill);
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.3, 0.55, 1, 12, 1, true),
      new T.MeshBasicMaterial({
        color: "#9dfcff",
        transparent: true,
        opacity: 0.8,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.name = "beam";
    group.add(beam);
    // Four inward arrows make the warning area identifiable without colour alone.
    for (let i = 0; i < 4; i++) {
      const arrow = new T.Mesh(
        new T.ConeGeometry(0.35, 0.85, 3),
        new T.MeshBasicMaterial({ color: "#fff1c4", side: T.DoubleSide }),
      );
      arrow.rotation.x = Math.PI / 2;
      arrow.rotation.z = (i * Math.PI) / 2;
      arrow.name = `arrow${i}`;
      group.add(arrow);
    }
    scene.add(group);
    return group;
  };
  return {
    draw(game: Game, elapsed: number, reduce: boolean) {
      game.flights.forEach((flight, i) => {
        if (!aircraft[i]) {
          aircraft[i] = makeAircraft();
          scene.add(aircraft[i]!);
          const shadow = new T.Mesh(new T.CircleGeometry(1, 16), planeShadow);
          shadow.rotation.x = -Math.PI / 2;
          shadow.scale.set(4, 2, 1);
          scene.add(shadow);
          shadows[i] = shadow;
        }
        const plane = aircraft[i]!;
        plane.visible = true;
        plane.position.set(flight.x, flight.y, flight.z);
        plane.rotation.set(
          0,
          Math.atan2(-flight.dx, -flight.dz),
          reduce ? 0 : Math.sin(elapsed * 0.6) * 0.045,
        );
        shadows[i]!.visible = true;
        shadows[i]!.position.set(
          flight.x,
          ground(flight.x, flight.z) + 0.05,
          flight.z,
        );
      });
      for (let i = game.flights.length; i < aircraft.length; i++) {
        aircraft[i]!.visible = false;
        shadows[i]!.visible = false;
      }
      game.shots.forEach((s, i) => {
        const visual = shots[i] ?? (shots[i] = shot());
        visual.visible = true;
        const laser = s.kind === "laser",
          radius = laser ? LASER_RADIUS : 1.1;
        const x = s.tx,
          z = s.tz,
          y = ground(x, z) + 0.09;
        const progress = 1 - s.remaining / Math.max(0.001, s.duration);
        const active = laser && s.remaining <= 0.45;
        const trap = visual.getObjectByName("trap")!;
        trap.visible = !laser;
        trap.position.set(s.x, ground(s.x, s.z) + s.y, s.z);
        trap.rotation.set(
          reduce ? 0 : elapsed * 5,
          reduce ? 0 : elapsed * 4,
          0,
        );
        const warning = visual.getObjectByName("warning") as T.Mesh<
          T.RingGeometry,
          T.MeshBasicMaterial
        >;
        warning.position.set(x, y, z);
        warning.scale.setScalar(radius);
        warning.material.color.set(
          laser ? (active ? "#b1ffff" : "#ff6950") : "#ffbd59",
        );
        warning.material.opacity = reduce
          ? 0.9
          : 0.6 + Math.sin(elapsed * 10) * 0.2;
        const fill = visual.getObjectByName("fill") as T.Mesh<
          T.CircleGeometry,
          T.MeshBasicMaterial
        >;
        fill.position.set(x, y - 0.01, z);
        fill.scale.setScalar(radius * Math.max(0.03, progress));
        fill.material.opacity = active ? 0.4 : 0.13;
        const beam = visual.getObjectByName("beam") as T.Mesh;
        // A faint aiming ray precedes the bright final beam.
        beam.visible = laser;
        const origin = new T.Vector3(s.x, s.y, s.z),
          target = new T.Vector3(x, y, z);
        direction.subVectors(origin, target);
        const length = direction.length();
        beam.position.copy(origin).add(target).multiplyScalar(0.5);
        beam.quaternion.setFromUnitVectors(up, direction.normalize());
        beam.scale.set(active ? 1 : 0.12, length, active ? 1 : 0.12);
        (beam.material as T.MeshBasicMaterial).opacity = active ? 0.78 : 0.16;
        for (let j = 0; j < 4; j++) {
          const arrow = visual.getObjectByName(`arrow${j}`)!;
          const a = (j * Math.PI) / 2;
          arrow.visible = laser;
          arrow.position.set(
            x + Math.cos(a) * (radius + 0.6),
            y + 0.04,
            z + Math.sin(a) * (radius + 0.6),
          );
          arrow.rotation.set(-Math.PI / 2, 0, a - Math.PI / 2);
        }
      });
      for (let i = game.shots.length; i < shots.length; i++)
        shots[i]!.visible = false;
    },
  };
}

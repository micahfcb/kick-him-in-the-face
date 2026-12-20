import * as T from "three";
import { MINI_LIFETIME, type Game } from "./game.ts";
import { ground } from "./field.ts";
import { BALL_MODEL_RADIUS } from "./visual-scale.ts";
import type { makeAthlete } from "./athlete.ts";

type Shooter = Pick<ReturnType<typeof makeAthlete>, "body" | "raiseHands">;
const up = new T.Vector3(0, 1, 0);

// A pair of beams or a five-ball volley can be active. Reuse the same small
// pool for every purchase, including the panel geometry of the real football.
export function handShots(parent: T.Object3D, football: () => T.Group) {
  const beams = new T.Group(),
    volley = new T.Group();
  beams.name = "Hand laser";
  volley.name = "Mini balls";
  parent.add(beams, volley);
  const light = (color: string, opacity = 1) =>
    new T.MeshBasicMaterial({
      color,
      toneMapped: false,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity === 1,
    });
  const edge = light("#12caff", 0.55),
    core = light("#e9ffff");
  const shaft = new T.CylinderGeometry(1, 1, 1, 8, 1, true);
  const pulse = new T.IcosahedronGeometry(1, 1);
  const tips = [new T.Vector3(), new T.Vector3()];
  const rays = tips.map(() => {
    const ray = new T.Group();
    const inside = new T.Mesh(shaft, core),
      outside = new T.Mesh(shaft, edge);
    outside.scale.set(3.1, 1, 3.1);
    ray.add(inside, outside);
    const spark = new T.Mesh(pulse, core),
      glow = new T.Mesh(pulse, edge);
    spark.add(glow);
    glow.scale.setScalar(1.65);
    beams.add(ray, spark);
    return { ray, spark };
  });
  const halo = new T.Mesh(
    new T.TorusGeometry(1, 0.055, 6, 32),
    light("#8affff"),
  );
  beams.add(halo);
  const trailGeometry = new T.ConeGeometry(0.105, 1, 6);
  const trailMaterial = light("#ffda55", 0.85);
  const shots = Array.from({ length: 5 }, () => {
    const ball = football();
    ball.scale.setScalar(0.15 / BALL_MODEL_RADIUS);
    ball.children.forEach((part) => {
      part.castShadow = false;
      if (part.name === "orange" || part.name === "rim") part.visible = false;
    });
    const trail = new T.Mesh(trailGeometry, trailMaterial);
    volley.add(ball, trail);
    return { ball, trail };
  });
  const end = new T.Vector3(),
    dir = new T.Vector3();
  return (g: Game, actors: Shooter[], camera: T.Camera, reduced: boolean) => {
    const beam = g.beams[0],
      pellet = g.minis[0];
    beams.visible = !!beam;
    volley.visible = !!pellet;
    if (!beam && !pellet) return;
    const owner = beam?.source ?? pellet.source;
    const caster = actors[owner],
      source = g.players[owner];
    if (beam) {
      const target = g.players[beam.target];
      const age = 1 - beam.remaining / beam.duration;
      const charge = T.MathUtils.smoothstep(age, 0, 0.23);
      const flash = reduced ? 1 : T.MathUtils.smoothstep(age, 0.28, 0.72);
      const dx = target.x - source.x,
        dz = target.z - source.z;
      caster.body.rotation.y = Math.atan2(-dx, -dz);
      caster.raiseHands(reduced ? 1 : charge, tips);
      end.set(
        target.x,
        ground(target.x, target.z) + 1.18 * actors[target.id].body.scale.x,
        target.z,
      );
      halo.position.copy(end);
      halo.quaternion.copy(camera.quaternion);
      halo.scale.setScalar(
        (reduced ? 0.84 : 1.14 - 0.49 * age) * actors[target.id].body.scale.x,
      );
      rays.forEach(({ ray, spark }, i) => {
        dir.subVectors(end, tips[i]);
        const radius = 0.012 + 0.033 * flash;
        ray.position.lerpVectors(tips[i], end, 0.5);
        ray.scale.set(radius, dir.length(), radius);
        ray.quaternion.setFromUnitVectors(up, dir.normalize());
        spark.position.copy(tips[i]);
        spark.scale.setScalar(0.08 + flash * 0.055);
      });
    } else {
      const age = MINI_LIFETIME - pellet.remaining;
      const lift = 1 - T.MathUtils.smoothstep(age, 0.18, 0.43);
      if (lift > 0 && source.alive) caster.raiseHands(lift, tips);
      shots.forEach(({ ball, trail }, i) => {
        const shot = g.minis[i];
        ball.visible = !!shot;
        trail.visible = !!shot && !reduced;
        if (!shot) return;
        const t = MINI_LIFETIME - shot.remaining;
        const start = T.MathUtils.smoothstep(t, 0, 0.55);
        const height =
          T.MathUtils.lerp(1.62 * caster.body.scale.x, 0.95, start) +
          0.65 * Math.sin(Math.min(t / 0.55, 1) * Math.PI);
        ball.position.set(shot.x, ground(shot.x, shot.z) + height, shot.z);
        // Ease each ball out of the near palm before it follows its lane.
        if (t < 0.085 && lift > 0) {
          const side = shot.vx * -source.dz + shot.vz * source.dx;
          ball.position.lerp(tips[side < 0 ? 0 : 1], 1 - t / 0.085);
        }
        if (!reduced) ball.rotation.set(t * shot.vz, 0, -t * shot.vx);
        dir.set(-shot.vx, 0, -shot.vz).normalize();
        trail.quaternion.setFromUnitVectors(up, dir);
        trail.scale.y = 1.15 * T.MathUtils.smoothstep(t, 0, 0.09);
        trail.position
          .copy(ball.position)
          .addScaledVector(dir, 0.08 + trail.scale.y / 2);
      });
    }
  };
}

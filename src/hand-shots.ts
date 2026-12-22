import * as T from "three";
import type { makeAthlete } from "./athlete.ts";
import { ground } from "./field.ts";
import { MINI_LIFETIME, type Game } from "./game.ts";
import { actionKit, cell } from "./scene/action-kit.ts";
import { POWER_COLOR } from "./scene/action-powers.ts";
import { Batch } from "./scene/batch.ts";
import { swatch } from "./scene/parts.ts";
import { BALL_MODEL_RADIUS } from "./visual-scale.ts";

type Shooter = Pick<ReturnType<typeof makeAthlete>, "body" | "raiseHands">;
const COUNT = 5,
  RADIUS = 0.2;

/** Hand Laser and Mini Balls. The lights and trails go into the shared kit;
 * the five small footballs are one draw with the shape of the real one. */
export function handShots(parent: T.Object3D, football: () => T.Group) {
  const kit = actionKit(parent);
  const sample = football().children[0] as T.Mesh | undefined;
  const balls = new Batch(
    parent,
    sample?.geometry.clone() ?? new T.IcosahedronGeometry(BALL_MODEL_RADIUS, 2),
    (sample?.material as T.Material) ?? new T.MeshBasicMaterial(),
    COUNT,
    { name: "miniBalls", values: true },
  );
  const tips = [new T.Vector3(), new T.Vector3()],
    end = new T.Vector3(),
    spot = new T.Object3D();
  const streak = cell("streak"),
    star = cell("star"),
    chevron = cell("chevron");

  function laser(g: Game, actors: readonly Shooter[], reduced: boolean) {
    const beam = g.beams[0]!,
      caster = actors[beam.source]!,
      source = g.players[beam.source]!,
      target = g.players[beam.target]!;
    const size = actors[beam.target]!.body.scale.x,
      age = 1 - beam.remaining / beam.duration;
    const charge = T.MathUtils.smoothstep(age, 0, 0.23),
      heat = reduced ? 1 : 0.35 + 0.65 * T.MathUtils.smoothstep(age, 0.2, 0.65);
    caster.body.rotation.y = Math.atan2(source.x - target.x, source.z - target.z);
    caster.raiseHands(reduced ? 1 : charge, tips);
    const pink = swatch(POWER_COLOR.laser),
      y = ground(target.x, target.z);
    end.set(target.x, y + 1.18 * size, target.z);
    for (const tip of tips) {
      kit.lights.beam(tip, end, 0.6 * heat, pink, 1);
      kit.lights.glow(tip.x, tip.y, tip.z, 0.9 + heat * 0.7, pink, 1, 0.2);
    }
    // A ring closes around the rival; full size means "hit".
    const close = reduced ? 1.2 : 2.5 - 1.3 * age;
    kit.hoops.ring(target.x, target.z, close * size, 0.3, pink, 1);
    kit.lights.glow(end.x, end.y, end.z, (1.4 + heat * 1.6) * size, pink, 0.9, 0.7);
    if (reduced) return;
    for (let j = 0; j < 3; j++) {
      const a = age * 9 + (j * Math.PI * 2) / 3,
        r = close * size;
      kit.cards.face(chevron, end.x + Math.cos(a) * r, end.y, end.z + Math.sin(a) * r, 0.6, pink, 1, a);
    }
  }

  function volley(g: Game, actors: readonly Shooter[], reduced: boolean) {
    const first = g.minis[0]!,
      caster = actors[first.source]!,
      source = g.players[first.source]!;
    const lift = 1 - T.MathUtils.smoothstep(MINI_LIFETIME - first.remaining, 0.18, 0.43);
    if (lift > 0 && source.alive) caster.raiseHands(lift, tips);
    const gold = swatch(POWER_COLOR.mini);
    for (const shot of g.minis) {
      const t = MINI_LIFETIME - shot.remaining,
        start = T.MathUtils.smoothstep(t, 0, 0.55),
        speed = Math.hypot(shot.vx, shot.vz) || 1,
        dx = shot.vx / speed,
        dz = shot.vz / speed;
      const height =
        T.MathUtils.lerp(1.62 * caster.body.scale.x, 0.95, start) + 0.65 * Math.sin(Math.min(t / 0.55, 1) * Math.PI);
      spot.position.set(shot.x, ground(shot.x, shot.z) + height, shot.z);
      // Ease each ball out of the near palm before it follows its lane.
      if (t < 0.085 && lift > 0) {
        const side = shot.vx * -source.dz + shot.vz * source.dx;
        spot.position.lerp(tips[side < 0 ? 0 : 1]!, 1 - t / 0.085);
      }
      spot.rotation.set(reduced ? 0 : t * shot.vz, 0, reduced ? 0 : -t * shot.vx);
      spot.scale.setScalar(RADIUS / BALL_MODEL_RADIUS);
      spot.updateMatrix();
      balls.add(spot.matrix);
      const { x, y, z } = spot.position;
      kit.hoops.ring(shot.x, shot.z, 0.42, 0.42, swatch("#0c2a26"), 0.3);
      if (reduced) continue;
      const length = 2.1 * T.MathUtils.smoothstep(t, 0, 0.12);
      kit.cards.along(streak, x - dx * length * 0.5, y, z - dz * length * 0.5, dx * length, 0, dz * length, 0.42, gold, 0.95);
      kit.lights.glow(x, y, z, 1.1, gold, 0.6);
      const back = 0.9 + ((t * 5 + shot.vx) % 1);
      kit.cards.face(star, x - dx * back, y, z - dz * back, 0.3, gold, 1, t * 9);
    }
  }

  return (g: Game, actors: readonly Shooter[], _camera: T.Camera, reduced: boolean) => {
    balls.begin();
    if (g.beams.length) laser(g, actors, reduced);
    if (g.minis.length) volley(g, actors, reduced);
    balls.end();
  };
}

import * as T from "three";
import { ground } from "../field.ts";
import { actionKit } from "./action-kit.ts";
import { timeline } from "./action-fx.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import { swatch, white } from "./parts.ts";
import { clearOfBack } from "./sight.ts";
import { toon } from "./toon.ts";

const LIMIT = 96;

/** One ball pushed out into five lobes, so that dust looks like a little cloud. */
function cloud() {
  const g = new T.IcosahedronGeometry(1, 3),
    at = g.getAttribute("position"),
    normal = g.getAttribute("normal"),
    ray = new T.Vector3(),
    hit = new T.Vector3();
  const lobes = [
    [0, 0.2, 0, 0.5],
    [0.36, -0.06, 0.1, 0.38],
    [-0.3, -0.04, 0.24, 0.4],
    [-0.14, -0.08, -0.36, 0.37],
    [0.16, 0, 0.36, 0.33],
  ].map(([x, y, z, r]) => ({ center: new T.Vector3(x, y, z), r: r! }));
  for (let i = 0; i < at.count; i++) {
    ray.fromBufferAttribute(at, i).normalize();
    let far = 0;
    for (const { center, r } of lobes) {
      const along = ray.dot(center),
        inside = along * along - center.lengthSq() + r * r;
      if (inside < 0 || along + Math.sqrt(inside) <= far) continue;
      far = along + Math.sqrt(inside);
      hit.copy(ray).multiplyScalar(far).sub(center).normalize();
    }
    at.setXYZ(i, ray.x * far, ray.y * far, ray.z * far);
    normal.setXYZ(i, hit.x, hit.y, hit.z);
  }
  return g;
}

/** Round puffs of dust and tumbling crumbs with real light on them: one draw,
 * fixed storage. Also runs the timeline of all other effects. This view draws
 * after every view that adds to the shared kit, and sends the kit. */
export function particleBursts(parent: T.Object3D, calm: () => boolean) {
  const kit = actionKit(parent);
  const fx = timeline(kit);
  const batch = new Batch(
    parent,
    cloud(),
    toon({ color: white, gloss: 0, rim: 0.8 }),
    LIMIT,
    { name: "particles" },
  );
  const spare = Array.from({ length: LIMIT }, () => ({
    place: new T.Object3D(),
    velocity: new T.Vector3(),
    color: new T.Color(),
    /** Above 0 a puff that swells to this size, else a crumb that falls. */
    puff: 0,
    life: 0,
    ttl: 0,
  }));
  const active: typeof spare = [];
  function take(x: number, y: number, z: number, color: string, puff: number, ttl: number) {
    // When all are busy, the oldest starts again.
    const p = spare.pop() ?? active.shift()!;
    p.place.position.set(x, y, z);
    p.place.rotation.set(0, puff ? Math.random() * 6.3 : 0, 0);
    p.color.copy(swatch(color));
    p.puff = puff;
    p.life = 0;
    p.ttl = ttl;
    active.push(p);
    return p;
  }
  return {
    fx,
    kit,
    burst(x: number, z: number, color: string, n = 9, height = 0.5) {
      if (calm()) n = Math.min(n, 3);
      for (let i = 0; i < n; i++)
        take(x, ground(x, z) + height, z, color, 0, 0.4 + Math.random() * 0.4).velocity.set(
          (Math.random() - 0.5) * 6,
          2 + Math.random() * 4,
          (Math.random() - 0.5) * 6,
        );
    },
    /** Round dust that rolls outward over the ground. */
    puffs(x: number, z: number, color: string, n: number, size: number, speed: number, from = 0.3) {
      if (calm()) return;
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random() * 0.6) / n) * Math.PI * 2,
          sx = Math.cos(a),
          sz = Math.sin(a),
          v = speed * (0.7 + Math.random() * 0.5);
        const px = x + sx * from,
          pz = z + sz * from;
        take(px, ground(px, pz) + size * 0.25, pz, color, size * (0.7 + Math.random() * 0.5), 0.34 + Math.random() * 0.2)
          .velocity.set(sx * v, 0.9 + Math.random(), sz * v);
      }
    },
    reset() {
      spare.push(...active.splice(0));
      fx.reset();
    },
    draw({ dt, reduce, game }: Frame) {
      const step = Math.min(Math.max(0, dt), 0.06);
      batch.begin();
      for (let i = active.length - 1; i >= 0; i--) {
        const p = active[i]!;
        p.life += step;
        if (p.life > p.ttl) {
          active.splice(i, 1);
          spare.push(p);
          continue;
        }
        const { place, velocity } = p,
          t = p.life / p.ttl;
        place.position.addScaledVector(velocity, step);
        if (p.puff > 0) {
          velocity.multiplyScalar(Math.exp(-step * 5));
          // Swells at once, then melts away from below.
          const size = p.puff * Math.min(1, t * 6 + 0.35) * (1 - t * t);
          place.scale.set(size, size * (1 - t * 0.25), size);
          place.position.y += step * p.puff * 0.7;
        } else {
          velocity.y -= step * 13;
          place.rotation.x += step * 4;
          place.rotation.z += step * 3;
          place.scale.setScalar(Math.max(0.01, (1 - t) * 0.23));
        }
        const { x, y, z } = place.position,
          free = clearOfBack(x, y, z, place.scale.x);
        if (free < 0.05) continue;
        place.scale.multiplyScalar(free);
        place.updateMatrix();
        batch.add(place.matrix, p.color);
      }
      batch.end();
      fx.draw(dt, reduce, game.players);
      kit.flush();
    },
  };
}
export type Particles = ReturnType<typeof particleBursts>;

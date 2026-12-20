import * as T from "three";
import { ground } from "./field.ts";

/** Bright mechanical sparks and a ground shock wave, with no persistent wreckage. */
export function wreckVisuals(scene: T.Scene) {
  const active: { group: T.Group; age: number }[] = [];
  const geometry = new T.RingGeometry(0.87, 1, 48),
    sparkGeometry = new T.SphereGeometry(1, 5, 4);
  const gold = new T.MeshBasicMaterial({ color: "#ffdf79" }),
    silver = new T.MeshBasicMaterial({ color: "#dffbff" });
  return {
    spawn(x: number, z: number) {
      const group = new T.Group();
      group.position.set(x, ground(x, z) + 0.12, z);
      for (let i = 0; i < 2; i++) {
        const ring = new T.Mesh(
          geometry,
          new T.MeshBasicMaterial({
            color: i ? "#fff7c9" : "#ffbc4b",
            transparent: true,
            opacity: 1,
            side: T.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        group.add(ring);
      }
      for (let i = 0; i < 18; i++) {
        const spark = new T.Mesh(sparkGeometry, i % 3 ? gold : silver);
        spark.userData.angle = (i * Math.PI * 2) / 18;
        spark.userData.speed = 3 + (i % 4) * 1.2;
        group.add(spark);
      }
      scene.add(group);
      active.push({ group, age: 0 });
    },
    draw(dt: number, reduce: boolean) {
      for (let i = active.length - 1; i >= 0; i--) {
        const effect = active[i]!;
        effect.age += Math.max(0, dt);
        const t = effect.age / 0.8;
        if (t >= 1) {
          effect.group.removeFromParent();
          effect.group.children
            .slice(0, 2)
            .forEach((o) => ((o as T.Mesh).material as T.Material).dispose());
          active.splice(i, 1);
          continue;
        }
        effect.group.children.forEach((child, j) => {
          if (j < 2) {
            child.scale.setScalar((reduce ? 1.6 : 1 + t * 6) * (j ? 0.7 : 1));
            ((child as T.Mesh).material as T.MeshBasicMaterial).opacity =
              (1 - t) * (j ? 0.7 : 1);
          } else {
            const angle = child.userData.angle,
              speed = child.userData.speed;
            const radius = (reduce ? 0.3 : effect.age) * speed;
            child.position.set(
              Math.cos(angle) * radius,
              0.6 + Math.sin(t * Math.PI) * 1.6,
              Math.sin(angle) * radius,
            );
            child.scale.set(
              0.055 * (1 - t),
              (0.22 + 0.2 * (j % 3)) * (1 - t),
              0.055 * (1 - t),
            );
            child.rotation.set(Math.sin(angle) * t, 0, -Math.cos(angle) * 1.2);
          }
        });
      }
    },
    dispose() {
      geometry.dispose();
      sparkGeometry.dispose();
      gold.dispose();
      silver.dispose();
      for (const e of active) {
        e.group.children
          .slice(0, 2)
          .forEach((o) => ((o as T.Mesh).material as T.Material).dispose());
        e.group.removeFromParent();
      }
      active.length = 0;
    },
  };
}

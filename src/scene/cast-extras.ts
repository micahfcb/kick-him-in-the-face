import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mergePainted, ringGeometry, ringMaterial } from "./parts.ts";

/** The leader's crown: larger than life, because a child must find it across
 * the pitch. Its rim sits at the origin. */
export function crownGeometry() {
  const parts: [T.BufferGeometry, string][] = [];
  const gold = "#ffc22e", pale = "#ffe27a", velvet = "#c4213d";
  const band = new T.LatheGeometry(
    [[0.15, 0], [0.176, 0], [0.182, 0.02], [0.176, 0.045], [0.172, 0.05], [0.15, 0.05]].map(([r, y]) => new T.Vector2(r, y)), 20);
  parts.push([band, pale]);
  parts.push([new T.SphereGeometry(0.155, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1).translate(0, 0.035, 0), velvet]);
  const points = 5;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 + Math.PI / 5;
    const blade = new T.ConeGeometry(0.128, 0.215, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.34)
      .rotateX(0.2).translate(0, 0.135, 0.172).rotateY(a);
    parts.push([blade, gold]);
    parts.push([new T.IcosahedronGeometry(0.03, 1).translate(0, 0.25, 0.197).rotateY(a), pale]);
    parts.push([new T.IcosahedronGeometry(0.021, 0).translate(0, 0.026, 0.184).rotateY(a), i % 2 ? "#28b7e8" : velvet]);
  }
  return mergePainted(parts);
}

/** Four fat stars on a ring, for a dizzy head. */
export function dizzyGeometry() {
  const star = (size: number) => {
    const p: number[] = [];
    const rim = (i: number) => {
      const a = (i * Math.PI) / 5, r = i % 2 ? 0.45 : 1;
      return [Math.sin(a) * r, Math.cos(a) * r, 0];
    };
    for (let i = 0; i < 10; i++) {
      p.push(...rim(i + 1), ...rim(i), 0, 0, 0.36);
      p.push(...rim(i), ...rim(i + 1), 0, 0, -0.36);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    return g.scale(size, size, size);
  };
  const stars = [0, 1, 2, 3].map((i) =>
    star(i % 2 ? 0.062 : 0.088).translate(0, i % 2 ? 0.05 : 0, 0.31).rotateY((i * Math.PI) / 2));
  const merged = mergeGeometries(stars);
  for (const g of stars) g.dispose();
  return merged;
}

/** The ring under a player: a color between two thin navy lines, so it reads
 * on snow, wet and dark turf alike. `instanceValue` 1 is the wide ring of the
 * player on this screen, 0 the slim ring of everybody else. */
export function standRing() {
  const middle = 0.68;
  const material = ringMaterial({
    onTurf: true,
    hooks: {
      vertexHead: "attribute float instanceValue; varying vec2 vBand;",
      vertex: /* glsl */ `
float side = sign(length(position.xz) - ${middle});
float line = mix(0.014, 0.028, instanceValue), wide = line + mix(0.024, 0.044, instanceValue);
transformed.xz = normalize(position.xz) * (${middle} + side * wide);
vBand = vec2(side, 1.0 - line / wide);`,
      surfaceHead: "varying vec2 vBand;",
      surface: /* glsl */ `
float across = abs(vBand.x), soft = fwidth(vBand.x) * 0.5;
albedo = mix(albedo, vec3(0.006, 0.018, 0.04), smoothstep(vBand.y - soft, vBand.y + soft, across));`,
    },
  });
  return { geometry: ringGeometry(middle + 0.05, 0.1, 56), material };
}

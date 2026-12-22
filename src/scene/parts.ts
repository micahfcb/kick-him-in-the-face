import * as T from "three";
import { unlit, type UnlitOptions } from "./toon.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const white = "#ffffff",
  gold = "#ffcb55";

const swatches = new Map<string, T.Color>();
/** Parse each CSS color once. Kits and markers use a small, fixed set. */
export function swatch(color: string): T.Color {
  let c = swatches.get(color);
  if (!c) {
    if (swatches.size >= 256) swatches.clear();
    swatches.set(color, (c = new T.Color(color)));
  }
  return c;
}

/** A flat ring that already lies on the ground plane. */
export function ringGeometry(radius: number, width: number, segments = 40) {
  return new T.RingGeometry(radius - width, radius, segments).rotateX(
    -Math.PI / 2,
  );
}

/** See-through markers of one plain color. By default the renderer draws such
 * a surface twice and looks its program up again each time. The result is the
 * same picture, so one pass is enough. */
export const seeThrough = {
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
} as const;

export function ringMaterial(options: UnlitOptions = {}) {
  return unlit({
    side: T.DoubleSide,
    depthWrite: false,
    ...options,
  });
}

/** Join parts into one geometry and paint each part with its own color. */
export function mergePainted(parts: [T.BufferGeometry, string][]) {
  const flat = parts.map(([geometry, color]) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    const c = swatch(color);
    const colors = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    return g;
  });
  const merged = mergeGeometries(flat);
  for (const g of flat) g.dispose();
  return merged;
}

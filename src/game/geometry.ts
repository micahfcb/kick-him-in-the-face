import { settle } from "../navigation.ts";

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const distance = (
  a: {
    x: number;
    z: number;
  },
  b: {
    x: number;
    z: number;
  },
) => Math.hypot(a.x - b.x, a.z - b.z);
export const direction = (x: number, z: number) => {
  const length = Math.hypot(x, z);
  return length > 0.0001
    ? {
        x: x / length,
        z: z / length,
      }
    : {
        x: 0,
        z: -1,
      };
};

/** The field uses XZ ground projection; terrain height is visual only. */
export function contain(
  p: { x: number; z: number },
  padding: number,
  limit: number,
  _dt: number,
) {
  Object.assign(p, settle(p.x, p.z, padding, limit));
}

/** First contact along a ball's movement, including contacts already overlapping. */
export function contact(
  start: { x: number; z: number },
  end: { x: number; z: number },
  target: { x: number; z: number },
  radius: number,
): number | undefined {
  const dx = end.x - start.x,
    dz = end.z - start.z;
  const ox = start.x - target.x,
    oz = start.z - target.z;
  const c = ox * ox + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return undefined;
  const half = ox * dx + oz * dz,
    disc = half * half - a * c;
  if (disc < 0) return undefined;
  const t = (-half - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : undefined;
}

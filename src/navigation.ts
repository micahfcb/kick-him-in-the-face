import { blocks } from "./streets.ts";
export type Point = { x: number; z: number };
const EPS = 0.015;
export function blocked(x: number, z: number, padding: number): boolean {
  return blocks.some(
    (b) =>
      Math.abs(x - b.x) < b.halfWidth + padding - 1e-7 &&
      Math.abs(z - b.z) < b.halfDepth + padding - 1e-7,
  );
}
/** Normalized ground ray; padding expands the physical building footprints. */
export function wallDistance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  padding: number,
): number {
  let nearest = Infinity;
  for (const b of blocks) {
    const minX = b.x - b.halfWidth - padding,
      maxX = b.x + b.halfWidth + padding;
    const minZ = b.z - b.halfDepth - padding,
      maxZ = b.z + b.halfDepth + padding;
    if (x > minX && x < maxX && z > minZ && z < maxZ) return 0;
    let enter = -Infinity,
      exit = Infinity;
    if (Math.abs(dx) < 1e-10) {
      if (x <= minX || x >= maxX) continue;
    } else {
      const a = (minX - x) / dx,
        c = (maxX - x) / dx;
      enter = Math.min(a, c);
      exit = Math.max(a, c);
    }
    if (Math.abs(dz) < 1e-10) {
      if (z <= minZ || z >= maxZ) continue;
    } else {
      const a = (minZ - z) / dz,
        c = (maxZ - z) / dz;
      enter = Math.max(enter, Math.min(a, c));
      exit = Math.min(exit, Math.max(a, c));
    }
    if (exit > Math.max(enter, 0) + 1e-8)
      nearest = Math.min(nearest, Math.max(0, enter));
  }
  return nearest;
}
function clear(a: Point, b: Point, padding: number): boolean {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return (
    length < 1e-6 ||
    wallDistance(
      a.x,
      a.z,
      (b.x - a.x) / length,
      (b.z - a.z) / length,
      padding,
    ) >=
      length - 1e-5
  );
}
/** Nearest safe point, also used for malformed spawns and a closing magic boundary. */
export function settle(
  x: number,
  z: number,
  padding: number,
  radius = Infinity,
): Point {
  if (!blocked(x, z, padding) && Math.hypot(x, z) <= radius + 1e-7)
    return { x, z };
  const candidates: Point[] = [
    { x: 0, z: 0 },
    { x: 0, z: Math.max(-radius, Math.min(radius, z)) },
    { x: Math.max(-radius, Math.min(radius, x)), z: 0 },
  ];
  const d = Math.hypot(x, z),
    ratio = Math.min(1, radius / Math.max(d, 1e-6));
  const projected = { x: x * ratio, z: z * ratio };
  candidates.push(projected);
  for (const b of blocks) {
    const hx = b.halfWidth + padding + EPS,
      hz = b.halfDepth + padding + EPS;
    for (const sx of [-1, 1]) {
      candidates.push({
        x: b.x + sx * hx,
        z: Math.max(b.z - hz, Math.min(b.z + hz, projected.z)),
      });
      for (const sz of [-1, 1])
        candidates.push({ x: b.x + sx * hx, z: b.z + sz * hz });
    }
    for (const sz of [-1, 1])
      candidates.push({
        x: Math.max(b.x - hx, Math.min(b.x + hx, projected.x)),
        z: b.z + sz * hz,
      });
  }
  return candidates
    .filter(
      (p) =>
        !blocked(p.x, p.z, padding) && Math.hypot(p.x, p.z) <= radius + 1e-6,
    )
    .reduce((a, b) =>
      Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b,
    );
}
/** Small-step collision movement slides along a wall instead of crossing it. */
export function slide(
  x: number,
  z: number,
  nx: number,
  nz: number,
  padding: number,
): Point {
  const start = settle(x, z, padding);
  x = start.x;
  z = start.z;
  if (clear(start, { x: nx, z: nz }, padding)) return { x: nx, z: nz };
  if (clear({ x, z }, { x: nx, z }, padding)) x = nx;
  if (clear({ x, z }, { x, z: nz }, padding)) z = nz;
  return { x, z };
}
type Graph = { nodes: Point[]; dist: number[][] };
const graphs = new Map<number, Graph>();
function graph(padding: number): Graph {
  let g = graphs.get(padding);
  if (g) return g;
  const nodes = blocks.flatMap((b) =>
    [-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({
        x: b.x + sx * (b.halfWidth + padding + EPS),
        z: b.z + sz * (b.halfDepth + padding + EPS),
      })),
    ),
  );
  const dist = nodes.map((a, i) =>
    nodes.map((b, j) =>
      i === j
        ? 0
        : clear(a, b, padding)
          ? Math.hypot(a.x - b.x, a.z - b.z)
          : Infinity,
    ),
  );
  for (let k = 0; k < nodes.length; k++)
    for (let i = 0; i < nodes.length; i++)
      for (let j = 0; j < nodes.length; j++)
        dist[i][j] = Math.min(dist[i][j], dist[i][k] + dist[k][j]);
  g = { nodes, dist };
  graphs.set(padding, g);
  return g;
}
const routes = new Map<string, Point>();
/** Visibility graph around expanded building corners; target is unchanged when visible. */
export function waypoint(
  x: number,
  z: number,
  tx: number,
  tz: number,
  padding: number,
): Point {
  const start = settle(x, z, padding),
    end = settle(tx, tz, padding);
  if (clear(start, end, padding)) return end;
  const key = `${padding}:${Math.round(start.x * 4)},${Math.round(start.z * 4)}:${Math.round(end.x * 4)},${Math.round(end.z * 4)}`;
  const cached = routes.get(key);
  if (
    cached &&
    Math.hypot(cached.x - start.x, cached.z - start.z) > 0.3 &&
    clear(start, cached, padding)
  )
    return cached;
  const { nodes, dist } = graph(padding);
  const ends = nodes.map((p) =>
    clear(p, end, padding) ? Math.hypot(p.x - end.x, p.z - end.z) : Infinity,
  );
  let best = Infinity,
    result = end;
  for (let i = 0; i < nodes.length; i++) {
    if (!clear(start, nodes[i], padding)) continue;
    const first = Math.hypot(nodes[i].x - start.x, nodes[i].z - start.z);
    if (first < 0.03) continue;
    for (let j = 0; j < nodes.length; j++) {
      const cost = first + dist[i][j] + ends[j];
      if (cost < best) {
        best = cost;
        result = nodes[i];
      }
    }
  }
  if (routes.size > 4000) routes.clear();
  routes.set(key, result);
  return result;
}

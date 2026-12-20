/** Shared world coordinates for artwork, collisions, pursuit and the camera. */
export type Block = { x: number; z: number; halfWidth: number; halfDepth: number };

// Three avenues in each direction with a clear sightline to the city landmark.
export const streets = [-22, 0, 22];
export const blocks: Block[] = [];
for (const x of [-33, -11, 11, 33]) {
  for (const z of [-33, -11, 11, 33]) {
    blocks.push({ x, z, halfWidth: 5, halfDepth: 5 });
  }
}

/** The same slopes as ground() in field.ts. A test compares them.
 * Use `onTurf: true` in toon() or unlit() to drape a flat model: world y becomes
 * a height above the grass, so a moving marker needs a new matrix only. */
export const GROUND_GLSL = /* glsl */ `
float turfHeight(vec2 p) {
  return 1.18 * cos(p.x * 0.072) * sin(p.y * 0.089)
    + 0.48 * sin(p.x * 0.119 + p.y * 0.045);
}
`;

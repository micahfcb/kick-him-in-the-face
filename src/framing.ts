// CSS viewport space controls the playable view, independently of framebuffer pixels.
export function framing(width: number, height: number) {
  const w = Math.max(1, width),
    h = Math.max(1, height);
  const aspect = w / h;
  const blend = Math.max(0, Math.min(1, (aspect - 1) / 0.2));
  const landscape = blend * blend * (3 - 2 * blend);
  // Phone landscape stays close. Extra vertical room buys a longer, wider street view.
  // Saturation limits avatar shrinkage on large monitors; width guards near-square views.
  const room = Math.max(0, Math.min(h, w / 1.2) - 430);
  const scale = 1 + 1.15 * (1 - Math.exp(-room / 190));
  const mix = (portrait: number, wide: number) =>
    portrait + (wide - portrait) * landscape;
  return {
    behind: mix(14.5, 10.5 * scale),
    eye: mix(5.5, 4.1 * scale),
    ahead: mix(5, 5 * scale),
    target: mix(1.75, 1.5 * scale),
    fov: 55,
  };
}

export function renderPixelRatio(width: number, height: number, dpr: number) {
  // Keep the existing phone ceiling, with at most 1.6M shaded pixels on tablets.
  // DOM labels and controls retain the native screen resolution.
  return Math.min(
    Math.max(0.1, dpr),
    1.65,
    Math.sqrt(1_600_000 / (Math.max(1, width) * Math.max(1, height))),
  );
}

// Negative half-spaces intersect in a narrow camera-to-player corridor above paving.
// Three.js clipIntersection removes only their common volume, preserving far landmarks.
export function sceneryCutaway(cx: number, cz: number, px: number, pz: number) {
  const length = Math.max(0.001, Math.hypot(px - cx, pz - cz));
  const fx = (px - cx) / length,
    fz = (pz - cz) / length;
  const rx = -fz,
    rz = fx;
  return [
    [-fx, 0, -fz, fx * cx + fz * cz - 1],
    [fx, 0, fz, -fx * px - fz * pz - 1.5],
    [rx, 0, rz, -rx * cx - rz * cz - 2],
    [-rx, 0, -rz, rx * cx + rz * cz - 2],
    [0, -1, 0, 0.3],
  ];
}

// CSS viewport space controls the playable view, independently of framebuffer pixels.
export function framing(width: number, height: number) {
  const w = Math.max(1, width),
    h = Math.max(1, height);
  const aspect = w / h;
  const blend = Math.max(0, Math.min(1, (aspect - 1) / 0.2));
  const landscape = blend * blend * (3 - 2 * blend);
  // Phone landscape stays close. Extra vertical room shows more of the pitch.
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

/** Translate with the athlete in XZ so uneven render intervals cannot vary
 * their screen position. Only the rolling terrain needs a damped follow. */
export function followPosition(
  current: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  dt: number,
  snap = false,
) {
  current.x = target.x;
  current.z = target.z;
  current.y = snap ? target.y : current.y +
    (target.y - current.y) * (1 - Math.exp(-Math.max(0, dt) * 7));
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

/** Keep the UI and camera at full size. Step down only the 3D buffer when
 * most of a sustained sample misses 30 fps. Ignore isolated loading hitches,
 * paused frames, and background tabs. Recover slowly to avoid oscillation. */
export function renderBudget() {
  let frames = 0,
    slow = 0,
    fast = 0,
    scale = 1;
  return (dt: number) => {
    if (dt <= 0 || !Number.isFinite(dt)) return scale;
    if (dt > 1 / 30 + 0.001) slow++;
    if (dt < 1 / 48) fast++;
    else fast = 0;
    if (++frames === 48) {
      if (slow >= 32) scale = scale === 1 ? 0.84 : 0.72;
      else if (fast >= 240) {
        scale = scale === 0.72 ? 0.84 : 1;
        fast = 0;
      }
      frames = slow = 0;
    }
    return scale;
  };
}

import * as T from "three";
import { renderPixelRatio } from "../framing.ts";
import { lightUniforms } from "./light.ts";

/** What the device can afford now. Views read it and drop decoration only.
 * Players, balls, gifts, danger, markers, signs and framing never depend on it. */
export type Detail = {
  /** 2 high, 1 normal, 0 low. */
  tier: 0 | 1 | 2;
  /** Share of the full 3D resolution. */
  scale: number;
  /** The soft glow pass is on. */
  glow: boolean;
  /** Share of decorative copies to draw: grass tufts, spectators, dust. */
  density: number;
  /** Decorative motion that costs work per frame: crowd, flags. */
  lively: boolean;
  /** Draw the shadow map again after this many frames. */
  shadowEvery: number;
};

/** From best to cheapest. See firstStep() for where a device begins. */
export const STEPS: readonly Detail[] = [
  { tier: 2, scale: 1, glow: true, density: 1, lively: true, shadowEvery: 1 },
  { tier: 1, scale: 0.88, glow: true, density: 0.6, lively: true, shadowEvery: 2 },
  { tier: 0, scale: 0.88, glow: false, density: 0.3, lively: false, shadowEvery: 2 },
  { tier: 0, scale: 0.72, glow: false, density: 0.15, lively: false, shadowEvery: 3 },
];

const SAMPLE = 48,
  /** The first samples are short, so a weak device settles in its first second. */
  EARLY = 16,
  SLOW = 1 / 48,
  FAST = 1 / 57;

/** Walks the steps from frame times. A sample must be mostly slow to step down.
 * Stepping up takes a long fast run, and twice as long after each step that
 * turned out too expensive, so the picture never flickers between two steps.
 * Ignores single hitches, paused frames and background tabs. */
export function qualityLadder(start = 0) {
  let step = start,
    samples = 0,
    frames = 0,
    slow = 0,
    fast = 0,
    patience = 300,
    rose = false;
  return (dt: number): Detail => {
    if (dt <= 0 || !Number.isFinite(dt)) return STEPS[step]!;
    if (dt > SLOW) slow++;
    fast = dt < FAST ? fast + 1 : dt > SLOW ? 0 : fast;
    const enough = samples < 3 ? EARLY : SAMPLE;
    if (++frames === enough) {
      samples++;
      if (slow * 3 >= enough * 2 && step < STEPS.length - 1) {
        // One very slow sample skips a step, to reach a playable rate at once.
        step = Math.min(STEPS.length - 1, step + (dt > 1 / 24 ? 2 : 1));
        if (rose) patience = Math.min(9600, patience * 2);
        rose = false;
        fast = 0;
      } else if (fast >= patience && step > 0) {
        step--;
        rose = true;
        fast = 0;
      }
      frames = slow = 0;
    }
    return STEPS[step]!;
  };
}

/** Tablets and phones begin at step 1 and weak ones at step 2, and earn the
 * better steps with steady fast frames. So the first seconds never stutter. */
export function firstStep(touch: boolean, cores = 8, memory = 8) {
  return (touch ? 1 : 0) + (cores <= 4 || memory <= 3 ? 1 : 0);
}

/** Seconds in which decoration and glow fade to a new step. */
const FADE = 2.5;

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  // Materials grade and convert their own pixels; see FINISH_GLSL.
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  return renderer;
}

/** Chooses the detail step and keeps the drawing buffer in step with it. */
export function qualityControl(
  renderer: T.WebGLRenderer,
  onResize: (width: number, height: number) => void,
) {
  let forced = -1;
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & {
    deviceMemory?: number;
  };
  const ladder = qualityLadder(
    firstStep(matchMedia("(pointer: coarse)").matches, hardwareConcurrency, deviceMemory),
  );
  const canvas = renderer.domElement;
  const state = {
    width: 0,
    height: 0,
    detail: { ...STEPS[0]! },
    /** Strength of the glow, 0 to 1. At 0 the scene skips the whole pass. */
    glow: 0,
  };
  let fresh = true;
  /** Take over a step. Copies of decoration and the glow change slowly. */
  function settle(step: Detail, dt: number) {
    const { density } = state.detail,
      share = fresh ? 1 : Math.min(dt, 0.1) / FADE,
      near = (from: number, to: number) =>
        from + Math.max(-share, Math.min(share, to - from));
    Object.assign(state.detail, step, { density: near(density, step.density) });
    // Too slow means at once: a dying glow would cost a full pass.
    state.glow = step.glow ? near(state.glow, 1) : 0;
    if (dt > 0 || forced >= 0) fresh = forced >= 0;
  }
  let scale = 0,
    sinceShadow = Infinity;
  return {
    state,
    /** For measurements: stay on one step, or -1 to choose automatically. */
    force(step: number) {
      forced = step;
      fresh = true;
    },
    /** Call first on each frame. Pass 0 for paused and hidden frames. */
    update(dt: number) {
      const automatic = ladder(dt);
      settle(STEPS[forced] ?? automatic, dt);
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const resized = w !== state.width || h !== state.height;
      if (!resized && state.detail.scale === scale) return;
      scale = state.detail.scale;
      state.width = w;
      state.height = h;
      renderer.setDrawingBufferSize(
        w,
        h,
        renderPixelRatio(w, h, devicePixelRatio) * scale,
      );
      renderer.getDrawingBufferSize(lightUniforms.uScreen.value);
      if (resized) onResize(w, h);
    },
    shadows(paused: boolean) {
      if (!paused && ++sinceShadow < state.detail.shadowEvery) return;
      renderer.shadowMap.needsUpdate = true;
      sinceShadow = 0;
    },
  };
}

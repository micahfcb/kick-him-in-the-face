import type { Reaction } from "./comedy.ts";

let context: AudioContext | undefined;
let muted = false;
export function setMuted(value: boolean) {
  muted = value;
}
export function unlockAudio() {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
  } catch {
    /* Audio is optional. */
  }
}
// Short pitch bends follow the player's tumble, skid or lift. Keep distant
// reactions quiet so the pitch never becomes a chorus of whistles.
const bends: Record<Reaction, number[]> = {
  ball: [180, 610, 310, 415, 175],
  car: [135, 360, 215, 150, 90],
  trap: [680, 800, 420, 220, 120],
  plane: [190, 310, 280, 460, 410, 710, 1020],
};

function tumble(ctx: AudioContext, kind: Reaction) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime;
  const duration = kind === "plane" ? 0.65 : 0.36;
  const notes = bends[kind];
  osc.type = kind === "car" ? "triangle" : "sine";
  osc.frequency.setValueAtTime(notes[0], start);
  notes.slice(1).forEach((pitch, i) => {
    osc.frequency.exponentialRampToValueAtTime(
      pitch,
      start + (duration * (i + 1)) / (notes.length - 1),
    );
  });
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(0.095, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.045, start + duration * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.01);
}

export function sound(kind: string, reaction?: Reaction) {
  if (!context || muted) return;
  const tones: Record<string, number[]> = {
    kick: [180, 110],
    hit: [520, 780, 1040],
    steal: [420, 230],
    pickup: [650, 950],
    out: [300, 140, 80],
    win: [523, 659, 784, 1047],
    power: [320, 640, 960],
    grow: [196, 294, 392, 588],
    shrink: [988, 784, 587, 494],
    mini: [740, 988, 831, 1109, 1245],
    boomerang: [440, 660, 880, 660, 440],
    laser: [1220, 910, 710],
    trap: [220, 120],
    wreck: [140, 75, 48],
  };
  try {
    if (reaction) return tumble(context, reaction);
    (tones[kind] ?? tones.power).forEach((frequency, i) => {
      const osc = context!.createOscillator(),
        gain = context!.createGain(),
        at = context!.currentTime + i * 0.065;
      osc.type = kind === "kick" || kind === "wreck" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(frequency, at);
      if (kind === "laser")
        osc.frequency.exponentialRampToValueAtTime(165, at + 0.12);
      gain.gain.setValueAtTime(
        kind === "laser" || kind === "mini" ? 0.07 : 0.12,
        at,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
      osc.connect(gain).connect(context!.destination);
      osc.start(at);
      osc.stop(at + 0.14);
    });
  } catch {
    /* Continue playing without sound. */
  }
}

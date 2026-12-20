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
export function sound(kind: string) {
  if (!context || muted) return;
  const tones: Record<string, number[]> = {
    kick: [180, 110],
    hit: [520, 780, 1040],
    steal: [420, 230],
    pickup: [650, 950],
    out: [300, 140, 80],
    win: [523, 659, 784, 1047],
    power: [320, 640, 960],
    trap: [220, 120],
    wreck: [140, 75, 48],
  };
  try {
    (tones[kind] ?? [500]).forEach((frequency, i) => {
      const osc = context!.createOscillator(),
        gain = context!.createGain(),
        at = context!.currentTime + i * 0.065;
      osc.type = kind === "kick" || kind === "wreck" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
      osc.connect(gain).connect(context!.destination);
      osc.start(at);
      osc.stop(at + 0.14);
    });
  } catch {
    /* Continue playing without sound. */
  }
}

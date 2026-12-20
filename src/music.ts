export type MusicState = "playing" | "paused" | "stopped";

// One decoded buffer and at most one audible source. A stopped source cannot be
// reused, so remember its position when a menu or the master mute pauses it.
export function createMatchMusic(
  ctx: AudioContext,
  load: () => Promise<ArrayBuffer> = async () => {
    const response = await fetch("./stadium-groove.mp3");
    if (!response.ok) throw new Error("Music unavailable");
    return response.arrayBuffer();
  },
) {
  let state: MusicState = "stopped";
  let muted = false;
  let visible = true;
  let disposed = false;
  let requested = false;
  let failed = false;
  let buffer: AudioBuffer | undefined;
  // stadium-groove.mp3 measures -19.1 dBFS RMS and -5.8 dBFS peak.
  // At 0.18, backing is about -34 dBFS RMS / 0.092 peak, below FX.
  const level = 0.18;
  let offset = 0;
  let voice: { source: AudioBufferSourceNode; gain: GainNode; at: number; offset: number } | undefined;
  let fading: typeof voice;
  const fade = 0.12;

  function disconnect(v: NonNullable<typeof voice>) {
    v.source.disconnect();
    v.gain.disconnect();
  }
  function clearFading() {
    if (!fading) return;
    const old = fading;
    fading = undefined;
    old.source.onended = null;
    try { old.source.stop(); } catch { /* Already ended. */ }
    disconnect(old);
  }
  function halt(gently: boolean) {
    clearFading();
    if (!voice) return;
    const old = voice;
    voice = undefined;
    offset = buffer ? (old.offset + Math.max(0, ctx.currentTime - old.at)) % buffer.duration : 0;
    old.source.onended = null;
    if (gently && ctx.state === "running") {
      // Restarting before the fade ends stops this tail first.
      fading = old;
      old.gain.gain.cancelScheduledValues(ctx.currentTime);
      old.gain.gain.setValueAtTime(old.gain.gain.value, ctx.currentTime);
      old.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
      old.source.onended = () => {
        disconnect(old);
        if (fading === old) fading = undefined;
      };
      old.source.stop(ctx.currentTime + fade);
    } else {
      old.source.stop();
      disconnect(old);
    }
  }
  function sync() {
    if (disposed) return;
    try {
      if (state !== "playing" || muted || !visible || ctx.state !== "running") {
        halt(visible && ctx.state === "running");
        return;
      }
      if (!requested) {
        requested = true;
        // Both fetch and decode failures are optional audio failures. A late
        // decode only starts if the latest lifecycle state still wants music.
        void Promise.resolve().then(load).then((data) => ctx.decodeAudioData(data)).then((decoded) => {
          if (disposed) return;
          if (!Number.isFinite(decoded.duration) || decoded.duration <= 0)
            throw new Error("Empty music buffer");
          buffer = decoded;
          sync();
        }).catch(() => { failed = true; });
      }
      if (!buffer || voice) return;
      clearFading();
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.25);
      source.connect(gain).connect(ctx.destination);
      const next = { source, gain, at: ctx.currentTime, offset };
      // Keep the source reachable even if start fails, for teardown.
      voice = next;
      source.start(0, offset);
    } catch {
      // Music never prevents a match or an effect from playing.
      try { halt(false); } catch { voice = undefined; }
    }
  }
  const changed = () => sync();
  ctx.addEventListener("statechange", changed);
  return {
    setState(next: MusicState) {
      state = next;
      sync();
      if (next === "stopped") offset = 0;
    },
    restart() {
      try { halt(false); } catch { /* Optional audio. */ }
      offset = 0;
      // A failed asset gets one new attempt at the next kickoff. Menu and
      // mute changes never retry, and a pending decode remains shared.
      if (failed) { failed = false; requested = false; }
      state = "playing";
      sync();
    },
    setMuted(value: boolean) { muted = value; sync(); },
    setVisible(value: boolean) { visible = value; sync(); },
    dispose() {
      disposed = true;
      ctx.removeEventListener("statechange", changed);
      try { halt(false); } catch { /* Context may already be closed. */ }
      buffer = undefined;
    },
  };
}

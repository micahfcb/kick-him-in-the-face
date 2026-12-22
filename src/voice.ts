/**
 * Short spoken lines for children who cannot read yet. Only voices installed on
 * the device are used, so no text ever goes to a network service. Without one,
 * the game stays silent.
 */
export type LineKind =
  /** Keeps GAP away from other ordinary lines. */
  | "ordinary"
  /** Answers a tap, such as a power's name. It needs no gap. */
  | "reply"
  /** The only kind that may cut off another line. */
  | "danger";

const GAP = 3000;
/** Some browsers lose the end of a line. Never wait longer than this for it. */
const LONGEST = 5000;

type Engine = Pick<SpeechSynthesis, "getVoices" | "speak" | "cancel">;

export function pickVoice(voices: SpeechSynthesisVoice[]) {
  const local = voices.filter(
    (voice) => voice.localService && /^en([-_]|$)/i.test(voice.lang),
  );
  return (
    local.find((voice) => voice.default) ??
    local.find((voice) => /^en[-_]US/i.test(voice.lang)) ??
    local[0]
  );
}

export function createVoice({
  engine = () => globalThis.speechSynthesis as Engine | undefined,
  utterance = (text: string) => new SpeechSynthesisUtterance(text),
  now = () => performance.now(),
  hidden = () => document.hidden,
}: {
  engine?: () => Engine | undefined;
  utterance?: (text: string) => SpeechSynthesisUtterance;
  now?: () => number;
  hidden?: () => boolean;
} = {}) {
  let muted = false;
  let unlocked = false;
  let current: SpeechSynthesisUtterance | null = null;
  let startedAt = 0;
  let ordinaryEnd = -Infinity;
  let ordinary = false;
  let chosen: SpeechSynthesisVoice | undefined;
  let searchedAt = -Infinity;

  const talking = () => current !== null && now() - startedAt < LONGEST;
  function finish(line: SpeechSynthesisUtterance) {
    if (current !== line) return;
    if (ordinary) ordinaryEnd = now();
    current = null;
  }
  /** Browsers fill their voice list late, so look again once a second. */
  function findVoice(speech: Engine) {
    if (!chosen && now() - searchedAt >= 1000) {
      searchedAt = now();
      chosen = pickVoice(speech.getVoices());
    }
    return chosen;
  }
  function speak(text: string, volume: number) {
    const speech = engine();
    const voice = speech && findVoice(speech);
    if (!speech || !voice) return false;
    const line = utterance(text);
    line.voice = voice;
    line.lang = voice.lang;
    line.rate = 1.05;
    line.pitch = 1.2;
    line.volume = volume;
    line.onend = line.onerror = () => finish(line);
    if (volume > 0) {
      current = line;
      startedAt = now();
    }
    speech.speak(line);
    return true;
  }
  function stop() {
    if (!current) return;
    finish(current);
    try {
      engine()?.cancel();
    } catch {
      /* Speech is optional. */
    }
  }

  return {
    /** Says a line now or not at all. Returns whether it was spoken. */
    say(text: string, kind: LineKind = "ordinary") {
      if (muted || hidden()) return false;
      if (kind !== "danger" && talking()) return false;
      if (kind === "ordinary" && now() - ordinaryEnd < GAP) return false;
      try {
        if (talking()) stop();
        ordinary = kind === "ordinary";
        return speak(text, 1);
      } catch {
        current = null;
        return false;
      }
    },
    /** Look for a voice before the tap that starts a match. The first search can
     * be slow, and some browsers answer it with an empty list. */
    prepare() {
      try {
        const speech = engine();
        if (speech) findVoice(speech);
      } catch {
        /* Speech is optional. */
      }
    },
    /** Call inside a tap. Safari only allows speech after one. */
    unlock() {
      if (unlocked) return;
      try {
        unlocked = speak(" ", 0);
      } catch {
        /* Speech is optional. */
      }
    },
    setMuted(value: boolean) {
      muted = value;
      if (value) stop();
    },
    stop,
  };
}
export type Voice = ReturnType<typeof createVoice>;

/** The game's one voice. It follows the sound setting. */
export const voice = createVoice();

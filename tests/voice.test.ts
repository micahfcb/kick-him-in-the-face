import test from "node:test";
import assert from "node:assert/strict";
import { createCommentary, hintLines } from "../src/loop/commentary.ts";
import { createMatch } from "../src/loop/match.ts";
import { createVoice, pickVoice } from "../src/voice.ts";
import type { LineKind, Voice } from "../src/voice.ts";

const speaker = (change: Partial<SpeechSynthesisVoice> = {}) =>
  ({ localService: true, lang: "en-US", default: false, name: "A", ...change }) as SpeechSynthesisVoice;

function studio(voices = [speaker()]) {
  let time = 0;
  let hidden = false;
  const spoken: string[] = [];
  let line: SpeechSynthesisUtterance | undefined;
  let cancels = 0;
  const voice = createVoice({
    engine: () => ({
      getVoices: () => voices,
      speak(next) {
        if (next.volume > 0) spoken.push(next.text);
        line = next;
      },
      cancel: () => void cancels++,
    }),
    utterance: (text) => ({ text }) as SpeechSynthesisUtterance,
    now: () => time,
    hidden: () => hidden,
  });
  return {
    voice,
    spoken,
    voices,
    cancels: () => cancels,
    wait: (ms: number) => void (time += ms),
    end: () => line!.onend?.({} as SpeechSynthesisEvent),
    hide: (value: boolean) => void (hidden = value),
  };
}

test("only installed English voices are used, and none means silence", () => {
  const remote = speaker({ localService: false });
  const french = speaker({ lang: "fr-FR" });
  assert.equal(pickVoice([remote, french]), undefined);
  const british = speaker({ lang: "en_GB" });
  const american = speaker();
  assert.equal(pickVoice([remote, british, american]), american);
  const favorite = speaker({ lang: "en-AU", default: true });
  assert.equal(pickVoice([american, favorite]), favorite);

  const s = studio([remote]);
  assert.equal(s.voice.say("Hello"), false);
  s.voices.push(american); // Browsers list their voices late.
  s.wait(1000);
  assert.equal(s.voice.say("Hello"), true);
});

test("a voice found before the tap is ready for the first line", () => {
  let searches = 0, time = 0;
  const spoken: number[] = [];
  const voice = createVoice({
    engine: () => ({
      // The first answer of some browsers is empty.
      getVoices: () => (++searches === 1 ? [] : [speaker()]),
      speak: (line) => void spoken.push(line.volume),
      cancel() {},
    }),
    utterance: (text) => ({ text }) as SpeechSynthesisUtterance,
    now: () => time,
    hidden: () => false,
  });
  voice.prepare();
  time = 1500;
  voice.prepare();
  assert.equal(searches, 2);
  assert.deepEqual(spoken, [], "looking for a voice says nothing");
  voice.unlock();
  assert.equal(searches, 2, "the tap itself does not search");
  assert.deepEqual(spoken, [0]);
});

test("lines never queue: ordinary ones keep a gap and danger cuts in", () => {
  const s = studio();
  assert.equal(s.voice.say("one"), true);
  assert.equal(s.voice.say("two"), false, "one is still playing");
  assert.equal(s.voice.say("Shield", "reply"), false);
  s.end();
  s.wait(2900);
  assert.equal(s.voice.say("two"), false, "too soon");
  assert.equal(s.voice.say("Shield", "reply"), true, "a tap gets its answer");
  assert.equal(s.voice.say("Car!", "danger"), true);
  assert.equal(s.cancels(), 1);
  s.end();
  s.wait(200);
  assert.equal(s.voice.say("two"), true);
  s.wait(5000);
  assert.equal(s.voice.say("Speed", "reply"), true, "a lost end does not block");
  assert.deepEqual(s.spoken, ["one", "Shield", "Car!", "two", "Speed"]);
});

test("mute, a hidden page and a broken engine all mean silence", () => {
  const s = studio();
  s.voice.say("one");
  s.voice.setMuted(true);
  assert.equal(s.cancels(), 1);
  s.wait(9000);
  assert.equal(s.voice.say("Car!", "danger"), false);
  s.voice.setMuted(false);
  s.hide(true);
  assert.equal(s.voice.say("two"), false);
  const missing = createVoice({ engine: () => undefined, now: () => 0, hidden: () => false });
  const broken = createVoice({
    engine: () => {
      throw new Error("no speech");
    },
    now: () => 0,
    hidden: () => false,
  });
  for (const voice of [missing, broken]) {
    voice.unlock();
    assert.equal(voice.say("Hello"), false);
    voice.stop();
  }
});

/** A voice that says everything it is asked, unless it is busy. */
function listener() {
  const lines: [string, LineKind][] = [];
  const state = { busy: false };
  const voice = {
    say(text: string, kind: LineKind = "ordinary") {
      if (state.busy && kind !== "danger") return false;
      lines.push([text, kind]);
      return true;
    },
  } as Voice;
  return { lines, state, voice };
}

test("commentary welcomes, warns once and drops a line that is no longer true", () => {
  const match = createMatch(0, "easy");
  const { game } = match;
  const me = game.players[0];
  game.goals.forEach((goal, i) => Object.assign(goal, { x: -70, z: i * 20 }));
  const { lines, state, voice } = listener();
  const comment = createCommentary(match, voice);
  comment(0);
  assert.match(lines[0][0], /^Welcome to /);

  game.cars.push({ x: me.x + 5, z: me.z, dx: 0, dz: 1, warning: 0, target: 0 } as (typeof game.cars)[number]);
  comment(100);
  comment(200);
  assert.deepEqual(lines.slice(1), [["Watch out! Car!", "danger"]]);
  game.cars.length = 0;
  comment(300);

  state.busy = true;
  match.coach.hint = "kick";
  comment(400);
  match.coach.hint = null;
  comment(500);
  state.busy = false;
  comment(600);
  assert.equal(lines.length, 2, "the hint is out of date");
  match.coach.hint = "chase";
  comment(700);
  assert.equal(lines.at(-1)![0], hintLines.chase);

  match.wheel = true;
  match.coach.hint = "move";
  comment(750);
  assert.equal(lines.pop()![0], "Hold to run!");
  match.toggleGoal("thunder");
  me.energy = 20;
  comment(800);
  comment(900);
  assert.deepEqual(lines.slice(3), [["Thunder is ready!", "ordinary"]]);
});

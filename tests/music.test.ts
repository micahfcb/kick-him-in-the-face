import test from "node:test";
import assert from "node:assert/strict";
import { createMatchMusic } from "../src/music.ts";

class Source {
  buffer: unknown;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  disconnected = false;
  offset = -1;
  stopAt: number | undefined;
  readonly ctx: Context;
  constructor(ctx: Context) { this.ctx = ctx; }
  connect(node: unknown) { return node; }
  disconnect() { this.disconnected = true; }
  start(_when: number, offset: number) { this.started = true; this.offset = offset; }
  stop(at = this.ctx.currentTime) { this.stopAt = at; }
}
class Context extends EventTarget {
  currentTime = 0;
  state = "running";
  destination = {};
  sources: Source[] = [];
  levels: number[] = [];
  decodes = 0;
  decodeFails = false;
  createGain() {
    const parameter = {
      value: 0,
      cancelScheduledValues() {},
      setValueAtTime(value: number) { parameter.value = value; },
      linearRampToValueAtTime: (value: number) => { parameter.value = value; this.levels.push(value); },
    };
    return { gain: parameter, connect: (node: unknown) => node, disconnect() {} };
  }
  createBufferSource() { const source = new Source(this); this.sources.push(source); return source; }
  async decodeAudioData() {
    this.decodes++;
    if (this.decodeFails) throw new Error("bad audio");
    return { duration: 64 } as AudioBuffer;
  }
  change(state: string) { this.state = state; this.dispatchEvent(new Event("statechange")); }
  get active() { return this.sources.filter((s) => s.started && (s.stopAt === undefined || s.stopAt > this.currentTime)); }
}
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function fixture(loader: () => Promise<ArrayBuffer> = async () => new ArrayBuffer(1)) {
  const ctx = new Context();
  const music = createMatchMusic(ctx as unknown as AudioContext, loader);
  return { ctx, music };
}

test("loads and decodes once, loops quietly, resumes the phrase across menus and master mute", async () => {
  let requests = 0;
  const { ctx, music } = fixture(async () => { requests++; return new ArrayBuffer(1); });
  music.restart();
  await flush();
  assert.equal(ctx.active.length, 1);
  assert.equal(ctx.sources[0].loop, true);
  assert.equal(ctx.sources[0].offset, 0);
  assert.ok(ctx.levels.includes(0.18));
  ctx.currentTime = 8;
  music.setState("paused");
  assert.equal(ctx.sources[0].stopAt, 8.12);
  ctx.currentTime = 11;
  music.setState("playing");
  assert.equal(ctx.sources[1].offset, 8);
  ctx.currentTime = 14;
  music.setMuted(true);
  ctx.currentTime = 20;
  music.setMuted(false);
  assert.equal(ctx.sources[2].offset, 11);
  assert.equal(requests, 1);
  assert.equal(ctx.decodes, 1);
  music.dispose();
  assert.equal(ctx.active.length, 0);
});

test("rapid pause, unmute and round restarts never leave two active loops", async () => {
  const { ctx, music } = fixture();
  music.restart(); await flush();
  for (let i = 0; i < 20; i++) {
    ctx.currentTime += 0.01;
    music.setState("paused");
    music.setState("playing");
    music.setMuted(true);
    music.setMuted(false);
    music.restart();
    assert.equal(ctx.active.length, 1);
    assert.equal(ctx.active[0].offset, 0);
  }
  music.dispose();
  assert.equal(ctx.active.length, 0);
  assert.ok(ctx.sources.every((s) => s.disconnected));
});

test("late decode honors muted, paused, stopped and disposed states", async () => {
  for (const state of ["muted", "paused", "stopped", "disposed"] as const) {
    let resolve!: (bytes: ArrayBuffer) => void;
    const { ctx, music } = fixture(() => new Promise((done) => { resolve = done; }));
    music.restart(); await flush();
    if (state === "muted") music.setMuted(true);
    else if (state === "disposed") music.dispose();
    else music.setState(state);
    resolve(new ArrayBuffer(1)); await flush();
    assert.equal(ctx.sources.length, 0, state);
    if (state !== "disposed") {
      music.setMuted(false);
      music.setState("playing");
      assert.equal(ctx.active.length, 1, state);
      music.dispose();
    }
  }
});

test("hidden and interrupted contexts stop immediately and retain the phrase", async () => {
  const { ctx, music } = fixture();
  music.restart(); await flush();
  ctx.currentTime = 6;
  music.setVisible(false);
  assert.equal(ctx.active.length, 0);
  ctx.currentTime = 15;
  music.setState("paused");
  music.setVisible(true);
  assert.equal(ctx.active.length, 0);
  music.setState("playing");
  assert.equal(ctx.active[0].offset, 6);
  ctx.currentTime = 17;
  ctx.change("interrupted");
  assert.equal(ctx.active.length, 0);
  ctx.change("running");
  assert.equal(ctx.active.length, 1);
  assert.equal(ctx.active[0].offset, 8);
  music.setState("stopped");
  ctx.currentTime = 18;
  music.setState("playing");
  assert.equal(ctx.active[0].offset, 0);
  music.dispose();
});

test("failures retry only on the next kickoff; in-flight restarts share a decode", async () => {
  for (const decodeFailure of [false, true]) {
    let calls = 0;
    const { ctx, music } = fixture(async () => {
      calls++;
      if (!decodeFailure && calls === 1) throw new Error("offline");
      return new ArrayBuffer(1);
    });
    ctx.decodeFails = decodeFailure;
    music.restart(); await flush();
    assert.equal(ctx.active.length, 0);
    music.setState("paused"); music.setState("playing");
    music.setMuted(true); music.setMuted(false);
    await flush();
    assert.equal(calls, 1);
    ctx.decodeFails = false;
    music.restart(); music.restart(); music.restart();
    await flush();
    assert.equal(calls, 2);
    assert.equal(ctx.active.length, 1);
    music.dispose();
  }
});

test("saved mute prevents loading; teardown and remount cannot revive the old loop", async () => {
  const old = fixture();
  old.music.setMuted(true); old.music.restart(); await flush();
  assert.equal(old.ctx.decodes, 0);
  old.music.setMuted(false); await flush();
  old.music.dispose();
  old.ctx.change("running");
  assert.equal(old.ctx.active.length, 0);
  const next = fixture();
  next.music.restart(); await flush();
  assert.equal(next.ctx.active.length, 1);
  assert.equal(old.ctx.active.length, 0);
  next.music.dispose();
});

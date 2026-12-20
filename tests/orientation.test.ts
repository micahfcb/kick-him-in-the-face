import test from "node:test";
import assert from "node:assert/strict";
import {
  createOrientation,
  inverseTurn,
  logicalScreenAngle,
  normalizeAngle,
} from "../src/orientation.ts";
import { createSteering } from "../src/steering.ts";

function phone(
  t: test.TestContext,
  angle = 90,
  width = 844,
  height = 390,
  touch = true,
) {
  const timers = new Map<number, () => void>();
  let nextTimer = 0;
  const document = Object.assign(new EventTarget(), {
    documentElement: { dataset: {} as { turn?: string } },
    visibilityState: "visible",
  });
  const orientation = Object.assign(new EventTarget(), { angle, type: "" });
  const device = Object.assign(new EventTarget(), {
    innerWidth: width,
    innerHeight: height,
    navigator: { maxTouchPoints: touch ? 5 : 0, userAgent: "test" },
    document,
    screen: { orientation },
    isSecureContext: true,
    DeviceOrientationEvent: {},
    matchMedia: () => ({ matches: false }),
    setTimeout: (callback: () => void) => {
      const id = ++nextTimer;
      timers.set(id, callback);
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  });
  const win = device as unknown as Window;
  const controller = createOrientation(win);
  t.after(() => controller.dispose());
  const dispatch = (type: string, payload = {}) =>
    device.dispatchEvent(Object.assign(new Event(type), payload));
  return {
    device,
    win,
    orientation,
    controller,
    dispatch,
    root: document.documentElement,
    settle() {
      const callbacks = [...timers.values()];
      timers.clear();
      callbacks.forEach((callback) => callback());
    },
    viewport(w: number, h: number) {
      device.innerWidth = w;
      device.innerHeight = h;
      dispatch("resize");
    },
    rotate(a: number) {
      orientation.angle = a;
      orientation.dispatchEvent(new Event("change"));
    },
  };
}

test("initial portrait uses clockwise landscape; desktop portrait and square remain natural", (t) => {
  const portrait = phone(t, 0, 390, 844);
  assert.equal(portrait.root.dataset.turn, "90");
  assert.equal(logicalScreenAngle(portrait.win), 90);
  const desktop = phone(t, 0, 500, 900, false);
  assert.equal(desktop.root.dataset.turn, undefined);
  const square = phone(t, 0, 700, 700);
  assert.equal(square.root.dataset.turn, undefined);
});

test("mobile and standalone detection work without a touch API", (t) => {
  const p = phone(t, 0, 390, 844, false);
  p.device.navigator.userAgent = "iPhone";
  p.controller.update();
  assert.equal(p.root.dataset.turn, "90");
  p.device.navigator.userAgent = "test";
  p.device.matchMedia = () => ({ matches: true });
  p.controller.update();
  assert.equal(p.root.dataset.turn, "90");
});

for (const side of [90, 270]) {
  for (const angleFirst of [true, false]) {
    test(`landscape ${side}: repeated rotations, ${angleFirst ? "angle" : "viewport"} arrives first`, (t) => {
      const p = phone(t, side);
      for (const portraitAngle of [0, 180, 0]) {
        if (angleFirst) p.rotate(portraitAngle);
        else {
          p.viewport(390, 844);
          assert.equal(p.root.dataset.turn, String(side === 90 ? 90 : -90));
        }
        assert.equal(logicalScreenAngle(p.win), side);
        if (angleFirst) p.viewport(390, 844);
        else p.rotate(portraitAngle);
        const expected = normalizeAngle(side - portraitAngle) === 90 ? 90 : -90;
        assert.equal(p.root.dataset.turn, String(expected));
        assert.equal(normalizeAngle(p.orientation.angle + expected), side);
        assert.equal(logicalScreenAngle(p.win), side);
        if (angleFirst) p.rotate(side);
        else p.viewport(844, 390);
        assert.equal(logicalScreenAngle(p.win), side);
        if (angleFirst) p.viewport(844, 390);
        else p.rotate(side);
        assert.equal(p.root.dataset.turn, undefined);
        assert.equal(logicalScreenAngle(p.win), side);
      }
    });
  }
}

test("landscape-native tablet retains its logical angle on either portrait side", (t) => {
  for (const landscape of [0, 180]) {
    const p = phone(t, landscape, 1024, 768);
    for (const portrait of [90, 270]) {
      p.rotate(portrait);
      p.viewport(768, 1024);
      const turn = Number(p.root.dataset.turn);
      assert.equal(normalizeAngle(portrait + turn), landscape);
      assert.equal(logicalScreenAngle(p.win), landscape);
      p.viewport(1024, 768);
      p.rotate(landscape);
    }
  }
});

test("stale initial landscape angle recovers after the viewport settles", (t) => {
  const p = phone(t, 0);
  p.rotate(90);
  p.settle();
  assert.equal(logicalScreenAngle(p.win), 90);
  p.viewport(390, 844);
  p.rotate(0);
  assert.equal(p.root.dataset.turn, "90");
  assert.equal(logicalScreenAngle(p.win), 90);
});

test("matching native landscape metadata recovers a stale initial angle immediately", (t) => {
  const p = phone(t, 0);
  p.orientation.type = "landscape-primary";
  p.rotate(90);
  assert.equal(logicalScreenAngle(p.win), 90);
});

test("Safari resume and delayed resize refresh presentation without replacing the document", (t) => {
  const p = phone(t);
  p.orientation.angle = 0;
  p.device.innerWidth = 390;
  p.device.innerHeight = 844;
  p.dispatch("pageshow");
  assert.equal(p.root.dataset.turn, "90");
  p.device.innerWidth = 844;
  p.device.innerHeight = 390;
  p.orientation.angle = 90;
  p.settle();
  assert.equal(p.root.dataset.turn, undefined);
  p.controller.dispose();
  p.viewport(390, 844);
  assert.equal(p.root.dataset.turn, undefined);
});

test("lock rejection is handled once per foreground lifecycle and retried after resume", async (t) => {
  const p = phone(t);
  let attempts = 0;
  Object.assign(p.orientation, {
    lock: async (value: string) => {
      assert.equal(value, "landscape");
      attempts++;
      throw new Error("gesture or installed mode required");
    },
  });
  p.dispatch("pointerdown");
  p.dispatch("pointerdown");
  await new Promise(setImmediate);
  p.dispatch("pointerdown");
  assert.equal(attempts, 1);
  p.dispatch("pageshow");
  p.dispatch("pointerdown");
  await new Promise(setImmediate);
  assert.equal(attempts, 2);
});

test("joystick inverse transform preserves every direction on both landscape sides", () => {
  for (const turn of [0, 90, -90] as const) {
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.4, -0.7],
    ]) {
      const screen = turn === 90 ? [-y, x] : turn === -90 ? [y, -x] : [x, y];
      const actual = inverseTurn(screen[0], screen[1], turn);
      assert.ok(Math.abs(actual.x - x) < 1e-9);
      assert.ok(Math.abs(actual.y - y) < 1e-9);
    }
  }
});

for (const sensor of ["deviceorientation", "devicemotion"]) {
  test(`${sensor} keeps steering and calibration through both portrait transitions`, async (t) => {
    for (const angle of [0, 90, 180, 270]) {
      const p = phone(t, angle);
      const steering = createSteering(() => {}, p.win);
      t.after(() => steering.dispose());
      let time = 100;
      t.mock.method(performance, "now", () => time);
      await steering.enable();
      const sample = (value: number) => {
        const radians = (angle * Math.PI) / 180;
        p.dispatch(
          sensor,
          sensor === "deviceorientation"
            ? {
                beta: value * Math.sin(radians),
                gamma: value * Math.cos(radians),
              }
            : {
                accelerationIncludingGravity: {
                  x: (-value / 3) * Math.cos(radians),
                  y: (value / 3) * Math.sin(radians),
                  z: 9.2,
                },
              },
        );
      };
      sample(0);
      time += 250;
      sample(15);
      const before = steering.read();
      assert.ok(before > 0.4);
      p.rotate(normalizeAngle(angle - 90));
      p.viewport(390, 844);
      time += 250;
      sample(15);
      assert.ok(steering.read() >= before);
      p.rotate(normalizeAngle(angle + 90));
      time += 250;
      sample(15);
      assert.ok(steering.read() >= before);
      p.viewport(844, 390);
      p.rotate(angle);
      time += 250;
      sample(-15);
      assert.ok(steering.read() < -0.4);
      t.mock.restoreAll();
    }
  });
}

test("legacy Safari negative angles select the remembered landscape side", (t) => {
  const p = phone(t, -90);
  Object.assign(p.device.screen, { orientation: undefined });
  Object.assign(p.device, { orientation: -90 });
  p.controller.update();
  p.viewport(390, 844);
  assert.equal(p.root.dataset.turn, "-90");
  Object.assign(p.device, { orientation: 0 });
  p.dispatch("orientationchange");
  assert.equal(p.root.dataset.turn, "-90");
  assert.equal(logicalScreenAngle(p.win), 270);
});

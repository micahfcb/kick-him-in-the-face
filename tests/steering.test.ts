import test from "node:test";
import assert from "node:assert/strict";
import { createSteering, lateral, turn } from "../src/steering.ts";

test("right edge down steers right on both phone sides and a landscape-native tablet", () => {
  const expected = Math.sin((20 * Math.PI) / 180);
  for (const [beta, gamma, angle] of [
    [20, 0, 90],
    [-20, 0, 270],
    [-20, 0, -90],
    [0, 20, 0],
    [0, -20, 180],
  ]) {
    assert.ok(Math.abs(lateral(beta, gamma, angle) - expected) < 1e-6);
    assert.ok(Math.abs(lateral(-beta, -gamma, angle) + expected) < 1e-6);
  }
  assert.equal(Math.abs(turn(lateral(-2, 0, 90))), 0);
  assert.equal(turn(0.6), 1);
  assert.equal(turn(-0.6), -1);
});

function tablet(t: test.TestContext) {
  const callbacks: string[] = [];
  const sensors = Object.assign(new EventTarget(), {
    isSecureContext: true,
    screen: { orientation: { angle: 90 } },
    DeviceOrientationEvent: {} as { requestPermission?: () => Promise<string> },
    setTimeout,
    clearTimeout,
  });
  const controller = createSteering(
    (mode) => callbacks.push(mode),
    sensors as unknown as Window,
  );
  t.after(() => controller.dispose());
  return {
    controller,
    callbacks,
    sensors,
    dispatch: (type: string, payload: object) =>
      sensors.dispatchEvent(Object.assign(new Event(type), payload)),
  };
}

test("unavailable, denied and unsupported sensors keep touch active", async (t) => {
  const { controller, callbacks, sensors } = tablet(t);
  sensors.isSecureContext = false;
  await controller.enable();
  assert.deepEqual(callbacks, ["touch"]);
  sensors.isSecureContext = true;
  sensors.DeviceOrientationEvent.requestPermission = async () => "denied";
  await controller.enable();
  assert.deepEqual(callbacks.slice(-2), ["waiting", "touch"]);
  sensors.DeviceOrientationEvent.requestPermission = async () => {
    throw new Error("blocked");
  };
  await controller.enable();
  assert.equal(callbacks.at(-1), "touch");
});

test("a late sensor permission cannot re-enable tilt after switching to touch", async (t) => {
  const { controller, callbacks, sensors, dispatch } = tablet(t);
  sensors.DeviceOrientationEvent.requestPermission = async () => "granted";
  const permission = controller.enable();
  controller.disable();
  await permission;
  dispatch("deviceorientation", { beta: 5, gamma: 0 });
  assert.deepEqual(callbacks, ["waiting", "touch"]);
});

test("steering calibrates at rest, turns, centers, handles screen rotation and releases listeners", async (t) => {
  const { controller, callbacks, sensors, dispatch } = tablet(t);
  let time = 100;
  t.mock.method(performance, "now", () => time);
  await controller.enable();
  dispatch("deviceorientation", { beta: null, gamma: null });
  assert.equal(callbacks.at(-1), "waiting");
  dispatch("deviceorientation", { beta: 10, gamma: 0 });
  assert.equal(callbacks.at(-1), "tilt");
  assert.equal(controller.read(), 0);
  time += 250;
  dispatch("deviceorientation", { beta: 35, gamma: 0 });
  assert.ok(controller.read() > 0.8);
  controller.center();
  assert.equal(controller.read(), 0);
  sensors.screen.orientation.angle = 270;
  dispatch("deviceorientation", { beta: -10, gamma: 0 });
  assert.equal(controller.read(), 0);
  time += 250;
  dispatch("deviceorientation", { beta: 15, gamma: 0 });
  assert.ok(controller.read() < -0.8);
  controller.disable();
  dispatch("deviceorientation", { beta: 35, gamma: 0 });
  assert.equal(controller.read(), 0);
  assert.equal(callbacks.at(-1), "touch");
});

test("accelerometer-only tablet supports steering", async (t) => {
  const { controller, callbacks, dispatch } = tablet(t);
  let time = 100;
  t.mock.method(performance, "now", () => time);
  await controller.enable();
  dispatch("devicemotion", {
    accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 },
  });
  assert.equal(callbacks.at(-1), "tilt");
  time += 250;
  dispatch("devicemotion", {
    accelerationIncludingGravity: { x: 0, y: 4, z: 8.8 },
  });
  assert.ok(controller.read() > 0.8);
});

test("a silent sensor times out to touch and ignores later readings", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { sensors, controller, callbacks, dispatch } = tablet(t);
  sensors.setTimeout = setTimeout;
  sensors.clearTimeout = clearTimeout;
  await controller.enable();
  t.mock.timers.tick(3500);
  dispatch("deviceorientation", { beta: 0, gamma: 0 });
  assert.deepEqual(callbacks, ["waiting", "touch"]);
});

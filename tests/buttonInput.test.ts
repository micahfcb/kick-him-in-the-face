import test from "node:test";
import assert from "node:assert/strict";
import { installButtonInput } from "../src/buttonInput.ts";

test("button feedback follows each pointer and keyboard lifetime", () => {
  class Button extends EventTarget {
    dataset: Record<string, string> = {};
    disabled = false;
    blocked = false;
    closest() {
      return this;
    }
    getAttribute() {
      return this.blocked ? "true" : null;
    }
  }
  const doc = Object.assign(new EventTarget(), {
    documentElement: { dataset: {} as Record<string, string> },
  });
  const win = new EventTarget();
  const saved = ["document", "window", "Element"].map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  Object.defineProperties(globalThis, {
    document: { configurable: true, value: doc },
    window: { configurable: true, value: win },
    Element: { configurable: true, value: Button },
  });
  const send = (
    type: string,
    target: Button,
    props = {},
    surface: EventTarget = doc,
  ) => {
    const event = new Event(type);
    Object.defineProperty(event, "target", { value: target });
    Object.assign(
      event,
      { pointerId: 1, button: 0, clientX: 10, clientY: 10 },
      props,
    );
    surface.dispatchEvent(event);
  };
  const a = new Button(),
    b = new Button();
  const dispose = installButtonInput();
  try {
    send("pointerdown", a);
    send("focusout", b);
    assert.equal(
      a.dataset.pressed,
      "true",
      "moving focus preserves new pointer press",
    );
    send("pointerdown", b, { pointerId: 2 });
    send("pointerup", a);
    assert.equal(a.dataset.pressed, undefined);
    assert.equal(b.dataset.pressed, "true", "other finger remains pressed");
    send("pointercancel", b, { pointerId: 2 });
    assert.equal(b.dataset.pressed, undefined);
    send("pointerdown", a);
    send("pointermove", a, { clientX: 30 });
    assert.equal(a.dataset.pressed, undefined, "drag clears feedback");
    send("pointerdown", a);
    send("lostpointercapture", a);
    assert.equal(a.dataset.pressed, undefined);
    for (const type of ["blur", "gameorientationchange"]) {
      send("pointerdown", a);
      send(type, a, {}, win);
      assert.equal(a.dataset.pressed, undefined, type);
    }
    send("pointerdown", a);
    send("visibilitychange", a);
    assert.equal(a.dataset.pressed, undefined);
    a.disabled = true;
    send("pointerdown", a);
    assert.equal(a.dataset.pressed, undefined, "disabled stays still");
    a.disabled = false;
    a.blocked = true;
    send("pointerdown", a);
    assert.equal(a.dataset.pressed, undefined, "aria-disabled stays still");
    a.blocked = false;
    send("keydown", a, { key: " " });
    assert.equal(doc.documentElement.dataset.input, "keyboard");
    assert.equal(a.dataset.pressed, "true");
    send("focusout", b);
    assert.equal(
      a.dataset.pressed,
      "true",
      "unrelated focus change does not clear held key",
    );
    send("keyup", a, { key: " " });
    assert.equal(a.dataset.pressed, undefined);
    send("keydown", a, { key: "Enter" });
    send("focusout", a);
    assert.equal(
      a.dataset.pressed,
      undefined,
      "keyboard focus loss clears press",
    );
    send("pointerdown", a);
    assert.equal(doc.documentElement.dataset.input, "pointer");
    dispose();
    assert.equal(a.dataset.pressed, undefined, "unmount clears press");
    send("pointerdown", b);
    assert.equal(b.dataset.pressed, undefined, "unmount removes handlers");
  } finally {
    dispose();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

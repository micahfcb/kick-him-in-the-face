import test from "node:test";
import assert from "node:assert/strict";
import { createPart } from "../src/ui/parts.ts";

const recovery = (online: boolean) => {
  const calls = { reloads: 0 };
  return {
    calls,
    reachable: async () => online,
    reload: () => void calls.reloads++,
  };
};

test("a part reports each step and is fetched once", async () => {
  let fetched = 0;
  const part = createPart([async () => fetched++, async () => "screen"]);
  const seen: number[] = [];
  part.subscribe(() => seen.push(part.state().done));
  assert.equal(part.value(), undefined);
  await Promise.all([part.load(), part.load()]);
  await part.load();
  assert.equal(fetched, 1);
  assert.deepEqual(seen, [1, 2]);
  assert.equal(part.value(), "screen");
});

test("a retry repeats only the failed step and never reloads after success", async () => {
  let first = 0;
  let second = 0;
  const online = recovery(true);
  const part = createPart(
    [
      async () => first++,
      async () => {
        if (second++ === 0) throw new Error("offline");
        return "screen";
      },
    ],
    online,
  );
  await part.load();
  assert.deepEqual(part.state(), { done: 1, steps: 2, failed: true });
  await part.retry();
  assert.deepEqual(part.state(), { done: 2, steps: 2, failed: false });
  assert.deepEqual([first, second, online.calls.reloads], [1, 2, 0]);
});

test("a file that is gone reloads the page, but only when the server answers", async () => {
  for (const isOnline of [true, false]) {
    const network = recovery(isOnline);
    const part = createPart(
      [() => Promise.reject(new Error("404"))],
      network,
    );
    await part.load();
    await part.retry();
    assert.equal(part.state().failed, true);
    assert.equal(network.calls.reloads, isOnline ? 1 : 0);
  }
});

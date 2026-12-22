import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeGift, makeParachute, PAPER, RIBBON } from "../src/gift.ts";

/** Height range of all points with this paint. */
function reach(g: T.BufferGeometry, paint: string) {
  const color = g.getAttribute("color"),
    position = g.getAttribute("position"),
    want = new T.Color(paint);
  let top = -Infinity,
    n = 0;
  for (let i = 0; i < color.count; i++) {
    const off = Math.abs(color.getX(i) - want.r) + Math.abs(color.getY(i) - want.g) + Math.abs(color.getZ(i) - want.b);
    if (off > 0.01) continue;
    n++;
    top = Math.max(top, position.getY(i));
  }
  return { top, n };
}

test("a present is one model: gold paper with a pale bow above the lid", () => {
  const gift = makeGift();
  const paper = reach(gift, PAPER),
    ribbon = reach(gift, RIBBON);
  assert.ok(paper.n > 0 && ribbon.n > 0);
  assert.ok(ribbon.top > paper.top + 0.15, "the bow sits above the lid");
});

test("the paper is matt and the distant model is much lighter", () => {
  const near = makeGift(),
    far = makeGift(true);
  const finish = near.getAttribute("finish"),
    color = near.getAttribute("color"),
    paper = new T.Color(PAPER);
  for (let i = 0; i < finish.count; i++)
    if (Math.abs(color.getX(i) - paper.r) + Math.abs(color.getZ(i) - paper.b) < 0.01) assert.ok(finish.getX(i) <= 0.5);
  assert.ok(far.index!.count < near.index!.count / 2);
  assert.ok(makeParachute().index!.count / 3 < 3000);
});

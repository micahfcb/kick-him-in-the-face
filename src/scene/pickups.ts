import * as T from "three";
import { ground } from "../field.ts";
import type { Crate, Pickup } from "../game.ts";
import { makeGift, makeParachute } from "../gift.ts";
import { actionKit, cell } from "./action-kit.ts";
import { propInk, propMaterial, sculpt, turned } from "./action-model.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import { gold, swatch } from "./parts.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { inTheWay } from "./sight.ts";

const VIEW = 78,
  /** Closer presents get a line, a bow with loops and a cast shadow. */
  NEAR = 24,
  SCALE = 0.76;
const RED = "#ff3a2c",
  AMBER = "#ffc02e";

/** A round plate with teeth around a lamp. The lamp takes the copy's color. */
function trapGeometry() {
  const m = sculpt();
  m.add(turned([[0, 0.02], [0.72, 0.02], [0.78, 0.12], [0.7, 0.24], [0.5, 0.26]], 14), "#39465c", { gloss: 0.5 });
  m.add(turned([[0.5, 0.2], [0.44, 0.42], [0.24, 0.56], [0, 0.6]], 12), "#ffffff", { paint: true, gloss: 0.9, kind: "lamp" });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.add(new T.ConeGeometry(0.17, 0.62, 4), "#fdf6e4", {
      at: [Math.sin(a) * 0.68, 0.46, Math.cos(a) * 0.68],
      turn: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3],
      hard: true,
      gloss: 0.7,
    });
  }
  return m.build();
}

type State = { turn: number; dropped: string; x: number; z: number; age: number; seen: number };

/** Size of the parachute. The whole of it must fit into the view. */
const CHUTE = 0.72;

/** Presents, traps and sky crates. Each item keeps its own turn and look,
 * whatever is collected around it, because its state hangs on the item. */
export function pickupsView(
  scene: T.Scene,
  shadows: ShadowMaterials,
  particles: Particles,
) {
  const kit = actionKit(scene),
    { fx } = particles;
  const paint = propMaterial(),
    ink = propInk();
  const solid = (batch: Batch) => {
    batch.mesh.castShadow = batch.mesh.receiveShadow = true;
    batch.mesh.customDepthMaterial = shadows.batched;
    return batch;
  };
  const gifts = solid(new Batch(scene, makeGift(), paint, 24, { name: "gift", outline: ink }));
  const distant = new Batch(scene, makeGift(true), paint, 64, { name: "giftFar" });
  const traps = solid(new Batch(scene, trapGeometry(), paint, 16, { name: "trap", outline: ink }));
  // A crate and its parachute turn see-through before the player.
  const crateThin = { value: 0 },
    chuteThin = { value: 0 };
  const glassCrate = solid(new Batch(scene, makeGift(), propMaterial(0, crateThin), 1, { name: "crateGlass" }));
  const chutes = solid(new Batch(scene, makeParachute(), propMaterial(0, chuteThin), 4, { name: "parachute", outline: ink }));
  const states = new Map<Pickup, State>();
  // A parachute that has done its work sinks and folds up.
  const landed: { x: number; z: number; age: number }[] = [];
  const spot = new T.Object3D();
  const sphere = new T.Sphere(new T.Vector3(), 1.6);
  const glint = cell("glint"),
    star = cell("star"),
    streak = cell("streak"),
    blob = cell("blob"),
    bang = cell("bang"),
    paper = cell("paper");
  let tick = 0;

  /** Someone took this present: open it, and let the gold fly to that player. */
  function taken(item: State, { game, hero }: Frame) {
    let best = -1,
      reach = 3.4;
    for (const p of game.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - item.x, p.z - item.z) - (p.magnet > 0 ? 10 : 0);
      if (d < reach) {
        reach = d;
        best = p.id;
      }
    }
    if (best < 0 || Math.hypot(item.x - hero.x, item.z - hero.z) > 40) return;
    const own = best === hero.id,
      y = ground(item.x, item.z) + 0.7;
    fx.spike(item.x, y, item.z, own ? 2.1 : 1.3, "#ffe487", { time: 0.3, push: -0.4 });
    fx.flecks(paper, item.x, y, item.z, "#ffb636", own ? 7 : 3, { size: 0.3, width: -1, speed: 4, up: 6 });
    if (!own) return;
    fx.wave(item.x, item.z, "#ffd766", 0.5, 2.8, { time: 0.4, width: 0.5 });
    fx.comets(item.x, y, item.z, best, "#ffd34d", 5, star, streak, 0.46);
  }

  /** A new present: a short light calls the child. */
  function arrived({ x, z }: Pickup, hero: { x: number; z: number }) {
    if (Math.hypot(x - hero.x, z - hero.z) > 42) return;
    fx.column(x, z, 7, 1.8, "#ffa02e", { time: 0.8, opacity: 0.8 });
    fx.wave(x, z, "#ffd34d", 0.4, 2.2, { time: 0.45, width: 0.4 });
  }

  function dropped(crate: Crate, { elapsed, reduce, dt }: Frame) {
    const share = T.MathUtils.clamp(crate.remaining / Math.max(0.01, crate.duration), 0, 1);
    const y = ground(crate.x, crate.z),
      height = 15 * share ** 1.25,
      sway = reduce ? 0 : Math.sin(elapsed * 1.5) * 0.16 * Math.min(1, share * 3);
    // A pillar of light and a ring that closes show where it comes down.
    // The light would wash out the colors of a player inside it.
    kit.lights.column(crate.x, y, crate.z, 5, 24, swatch("#ffa02e"), 0.6 - 0.45 * inTheWay(crate.x, y, crate.z, 1.8, 9));
    kit.lights.pool(crate.x, y + 0.12, crate.z, 9, swatch("#ffa02e"), 0.55);
    kit.hoops.ring(crate.x, crate.z, 3, 0.42, swatch(gold), 1, 1, reduce ? 0 : elapsed * 0.7, 0.08, true);
    kit.hoops.ring(crate.x, crate.z, 3 + share * 7, 0.36, swatch("#fff3c4"), 1 - share * 0.4);
    spot.position.set(crate.x + sway * 5, y + height, crate.z);
    spot.rotation.set(0, elapsed * (reduce ? 0 : 0.35), sway);
    spot.scale.setScalar(1.75);
    spot.updateMatrix();
    const thin = inTheWay(spot.position.x, spot.position.y, crate.z, 1.1, 2.3, 0.9);
    // Its many layers lie over each other, so each has to be thinner than a body.
    crateThin.value = Math.max(crateThin.value, thin * 1.35);
    (thin > 0 ? glassCrate : gifts).add(spot.matrix);
    spot.scale.setScalar(CHUTE);
    spot.position.y += 1.15;
    spot.updateMatrix();
    chute(CHUTE);
    if (dt > 0 && !reduce && (tick & 7) === 0)
      fx.flecks(star, spot.position.x, spot.position.y + 1, crate.z, "#ffe07a", 1, {
        speed: 2.5, up: 0.5, fall: 3, size: 0.5, time: 1.3,
      });
  }

  /** The parachute stands at `spot`. The canopy counts, not the thin lines. */
  function chute(tall: number) {
    const { x, y, z } = spot.position;
    chuteThin.value = Math.max(chuteThin.value, inTheWay(x, y + 5.2 * tall, z, 4.4 * CHUTE, 3.2 * tall, 3));
    chutes.add(spot.matrix);
  }

  function touchdown(x: number, z: number) {
    landed.push({ x, z, age: 0 });
    const y = ground(x, z);
    fx.wave(x, z, "#ffd34d", 1, 9, { time: 0.6, width: 1.1 });
    fx.wave(x, z, "#ffffff", 0.5, 6, { time: 0.5, width: 0.6, delay: 0.1 });
    fx.spike(x, y + 1.6, z, 5.4, "#ffc52e", { time: 0.45, push: -1.6 });
    fx.spike(x, y + 1.6, z, 3.4, "#fff6d8", { time: 0.4, push: -1.4, turn: 0.5 });
    fx.glow(x, y + 1.5, z, 8, "#ffa02e", { time: 0.45, opacity: 0.6 });
    particles.puffs(x, z, "#fff7e2", 10, 1.1, 7);
    for (const color of ["#ffc52e", "#f35c83", "#ffffff"])
      fx.flecks(paper, x, y + 1.4, z, color, 9, { size: 0.42, width: -1, speed: 6, up: 9, time: 1.5, fall: 9 });
  }

  function present(item: Pickup, state: State, near: boolean, distance: number, frame: Frame) {
    const { elapsed, reduce } = frame;
    // A little jump now and then calls to the child. Each present has its own beat.
    const beat = reduce ? 1 : ((elapsed + state.seen) % 3.2) / 0.55;
    const jump = beat < 1 ? Math.sin(beat * Math.PI) : 0;
    const grow = Math.min(1, 0.3 + state.age * 4);
    const y = ground(item.x, item.z);
    spot.position.set(item.x, y + 0.02 + jump * 0.34, item.z);
    spot.rotation.set(0, state.turn, jump * 0.1);
    spot.scale.set(SCALE * grow * (1 - jump * 0.06), SCALE * grow * (1 + jump * 0.12), SCALE * grow);
    spot.updateMatrix();
    (near ? gifts : distant).add(spot.matrix);
    if (distance > 44) return;
    kit.cards.lie(blob, item.x, y + 0.05, item.z, 1.7, 1.6, 0, undefined, 0.55 * (1 - jump * 0.3));
    const wink = reduce ? 0.7 : Math.max(0, Math.sin(elapsed * 2 + state.turn * 3));
    if (wink > 0.05)
      kit.cards.face(glint, item.x + 0.28, y + 0.98 + jump * 0.34, item.z, 0.75 * wink, undefined, 1, elapsed * 0.6, 0.5);
    if (distance < 13) {
      kit.lights.pool(item.x, y + 0.1, item.z, 3.4, swatch("#ffa02e"), 0.4);
    }
  }

  function trap(item: Pickup, state: State, distance: number, { elapsed, reduce }: Frame) {
    const arming = (item.arm ?? 0) > 0,
      y = ground(item.x, item.z);
    if (arming && state.dropped !== `${item.x}:${item.z}`) {
      state.dropped = `${item.x}:${item.z}`;
      particles.puffs(item.x, item.z, "#e8dfc2", 6, 0.6, 3);
    }
    const beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * (arming ? 12 : 5));
    const color = swatch(arming ? (beat > 0.5 ? AMBER : "#8f8463") : RED);
    spot.position.set(item.x, y + 0.02, item.z);
    spot.rotation.set(0, 0, 0);
    // Teeth stay low until the trap is live.
    spot.scale.set(1, arming ? 0.45 : 1, 1);
    spot.updateMatrix();
    traps.add(spot.matrix, color);
    if (arming) {
      kit.hoops.ring(item.x, item.z, 1.45, 0.2, swatch(AMBER), 0.95, 1, 0, 0.08, true);
      return;
    }
    kit.hoops.ring(item.x, item.z, 1.5, 1.5, swatch(RED), 0.34);
    kit.hoops.ring(item.x, item.z, 1.5 + beat * 0.12, 0.26, swatch(RED), 1);
    if (distance < 34) kit.signs.face(bang, item.x, y + 1.75, item.z, T.MathUtils.clamp(distance * 0.055, 0.8, 1.5));
  }

  return {
    reset() {
      states.clear();
      landed.length = 0;
    },
    draw(frame: Frame) {
      const { game, hero, dt, frustum, show } = frame;
      tick++;
      const batches = [gifts, distant, traps, chutes, glassCrate];
      crateThin.value = chuteThin.value = 0;
      for (const b of batches) b.begin();
      for (const state of states.values()) state.age = -1 - state.age;
      if (!show)
        for (const item of game.pickups) {
          let state = states.get(item);
          if (!state) {
            if (game.time > 1 && dt > 0 && item.kind === "gift") arrived(item, hero);
            states.set(
              item,
              (state = {
                turn: item.kind === "gift" ? Math.atan2(item.x, item.z) : 0,
                dropped: "",
                x: item.x,
                z: item.z,
                // Presents of the kickoff are there already; later ones pop up.
                age: game.time < 1 ? -2 : -1,
                seen: Math.abs(item.x * 0.37 + item.z * 0.61) % 3.2,
              }),
            );
          }
          // Marked again as present; whoever stays negative has left the pitch.
          state.age = -1 - state.age + Math.max(0, dt);
          state.x = item.x;
          state.z = item.z;
          const distance = Math.hypot(item.x - hero.x, item.z - hero.z);
          if (distance > VIEW) continue;
          sphere.center.set(item.x, ground(item.x, item.z) + 0.6, item.z);
          const near = distance < NEAR;
          // A model behind the camera can still cast its shadow into view.
          if (distance > 14 && !frustum.intersectsSphere(sphere)) continue;
          if (item.kind === "gift") present(item, state, near, distance, frame);
          else trap(item, state, distance, frame);
        }
      for (const [item, state] of states) {
        if (state.age >= 0) continue;
        states.delete(item);
        if (show || dt <= 0) continue;
        if (item.kind === "gift") taken(state, frame);
        else if (Math.hypot(state.x - hero.x, state.z - hero.z) < 40) {
          // Swept away or sprung: it turns into a harmless puff.
          fx.wave(state.x, state.z, "#35e0f2", 0.4, 2.6, { time: 0.4, width: 0.5 });
          fx.flecks(star, state.x, ground(state.x, state.z) + 0.6, state.z, "#b8fbff", 5, { size: 0.45, speed: 3, up: 6 });
          particles.puffs(state.x, state.z, "#eafcff", 5, 0.55, 4);
        }
      }
      if (!show) for (const crate of game.crates) dropped(crate, frame);
      for (const e of game.events) if (e.kind === "crate" && e.source === 1) touchdown(e.x, e.z);
      for (let i = landed.length - 1; i >= 0; i--) {
        const l = landed[i]!;
        l.age += Math.max(0, dt) / 0.55;
        if (l.age >= 1) {
          landed.splice(i, 1);
          continue;
        }
        const k = l.age;
        const wide = CHUTE * (1 + k * 0.2) * (1 - k ** 3);
        // It lets go of the box, floats up a little and folds away.
        spot.position.set(l.x, ground(l.x, l.z) + 1.15 + k * 2.4, l.z);
        spot.rotation.set(0, k * 0.8, 0);
        spot.scale.set(wide, CHUTE * (1 - k * k), wide);
        spot.updateMatrix();
        chute(CHUTE * (1 - k * k));
      }
      for (const b of batches) b.end();
      if (chuteThin.value > 0.1) chutes.bare();
    },
    dispose() {},
  };
}

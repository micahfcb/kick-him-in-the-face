import * as T from "three";
import { teams } from "../cities.ts";
import { ground } from "../field.ts";
import type { Player } from "../game.ts";
import { cell } from "./action-kit.ts";
import { propInk, propMaterial, sculpt, soft, turned } from "./action-model.ts";
import { Batch } from "./batch.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";
import { swatch } from "./parts.ts";
import type { Actor } from "./players.ts";
import type { ShadowMaterials } from "./shadows.ts";
import { unlit } from "./toon.ts";

/** Real seconds that a great hit slows the match, and the rest before the next. */
export const SLOW_TIME = 0.34,
  SLOW_REST = 2.2;
const GOLD = "#ffc21f",
  FALL = 8;
/** Heights of the steps for first, second and third, and their places. */
const STEP = [1.55, 1.05, 0.7] as const,
  PLACE = [0, -1.6, 1.6] as const,
  TOP = [GOLD, "#cfdbe6", "#e2914f"] as const;
const BADGE = [cell("one"), cell("two"), cell("three")] as const;

const ease = (t: number) => {
  const k = T.MathUtils.clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
const spring = (t: number) => {
  const u = T.MathUtils.clamp(t, 0, 1) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};

/** One step, as high as the first place; lower places stand deeper in the
 * ground. The copy's color paints the top. */
function stepGeometry() {
  const m = sculpt(),
    h = STEP[0];
  m.add(soft(1.56, h + 1, 1.7, 0.1, 2), "#ffffff", { at: [0, (h - 1) / 2, 0], gloss: 0.35 });
  m.add(soft(1.66, 0.2, 1.8, 0.09, 2), "#ffffff", { at: [0, h - 0.02, 0], gloss: 0.9, paint: true });
  return m.build();
}
const baseGeometry = () =>
  sculpt()
    .add(soft(5.3, 1.4, 2.3, 0.12, 2), "#1d63c4", { at: [0, -0.5, 0.05], gloss: 0.5 })
    .build();

/** The cup of the champion: polished gold, two handles and a star. */
function trophyGeometry() {
  const m = sculpt();
  m.add(soft(0.62, 0.2, 0.62, 0.05, 2), "#1d3f9c", { at: [0, 0.1, 0], gloss: 0.8 });
  m.add(
    turned(
      [
        [0, 0.2], [0.25, 0.2], [0.25, 0.27], [0.12, 0.34], [0.075, 0.44], [0.12, 0.5], [0.075, 0.56],
        [0.17, 0.62], [0.31, 0.76], [0.38, 0.96], [0.4, 1.2], [0.45, 1.24], [0.45, 1.29], [0.38, 1.29],
        [0.34, 1.1], [0.2, 0.85], [0, 0.8],
      ],
      22,
    ),
    GOLD,
    { gloss: 1 },
  );
  for (const side of [-1, 1])
    m.add(new T.TorusGeometry(0.2, 0.05, 8, 16, Math.PI * 1.25), GOLD, {
      at: [side * 0.4, 1, 0],
      turn: [0, side > 0 ? 0 : Math.PI, -Math.PI * 0.62],
      gloss: 1,
    });
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? 0.075 : 0.17;
    star[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  for (const side of [0, Math.PI])
    m.add(new T.ExtrudeGeometry(star, { depth: 0.07, bevelEnabled: false }), "#fff6cf", {
      at: [0, 1.02, side ? -0.34 : 0.34],
      turn: [0, side, 0],
      gloss: 0.7,
      hard: true,
    });
  return m.build();
}

/** Paper that rains around the winner. The GPU moves it: one draw, no work here. */
function paperRain(scene: T.Scene, count: number) {
  const time = { value: 0 };
  const batch = new Batch(
    scene,
    new T.PlaneGeometry(0.15, 0.1),
    unlit({
      side: T.DoubleSide,
      haze: false,
      hooks: {
        uniforms: { uFall: time },
        vertexHead: "attribute float instanceValue; uniform float uFall;",
        vertex: /* glsl */ `
          float seed = instanceValue, turn = uFall * (3.0 + fract(seed * 7.0) * 4.0) + seed * 40.0;
          float c = cos(turn), s = sin(turn);
          transformed.yz = vec2(c * position.y, s * position.y);
          float c2 = cos(seed * 90.0 + uFall), s2 = sin(seed * 90.0 + uFall);
          transformed.xz = vec2(c2 * transformed.x - s2 * transformed.z, s2 * transformed.x + c2 * transformed.z);
          transformed *= 1.0 + fract(seed * 31.0) * 0.6;`,
        place: /* glsl */ `
          float gone = uFall * (1.3 + fract(seed * 13.0) * 0.9) - fract(seed * 57.0) * ${FALL.toFixed(1)};
          if (gone < 0.0) world.xyz = instanceMatrix[3].xyz;
          else {
            world.y += ${FALL.toFixed(1)} - mod(gone, ${FALL.toFixed(1)});
            world.x += sin(uFall * 1.7 + seed * 50.0) * 0.35;
          }`,
      },
    }),
    count,
    { name: "confetti", values: true },
  );
  return { batch, time };
}

/** Slow motion after a great knockout, and the show after a round or a cup.
 * scene.ts calls these in this order on every frame: begin(frame), then all
 * views, then draw(frame, actors). */
export function showView(scene: T.Scene, particles: Particles, shadows: ShadowMaterials) {
  const { kit, fx } = particles;
  const models = [
    new Batch(scene, stepGeometry(), propMaterial(), 3, { name: "podium", outline: propInk() }),
    new Batch(scene, baseGeometry(), propMaterial(), 1, { name: "podiumBase", outline: propInk() }),
    new Batch(scene, trophyGeometry(), propMaterial(0.16), 3, { name: "trophy", outline: propInk() }),
  ] as const;
  const [podium, foot, trophy] = models;
  for (const { mesh } of models) {
    mesh.castShadow = true;
    mesh.customDepthMaterial = shadows.batched;
  }
  podium.mesh.receiveShadow = true;
  const PAPERS = 150,
    paper = paperRain(scene, PAPERS);
  const spot = new T.Object3D(),
    center = new T.Vector3(),
    palms = new T.Vector3(),
    goal = new T.PerspectiveCamera();
  const star = cell("star"),
    glint = cell("glint");
  /** Real seconds since the last great hit. */
  let since = 99,
    base = 0,
    next = 0,
    open = false,
    /** Everybody on stage, best first. */
    ranking: Player[] = [];

  const calmDown = () => {
    open = false;
    for (const b of [...models, paper.batch]) {
      b.begin();
      b.end();
    }
  };

  /** Who stands where. The order decides everything, so it is made once. */
  function start({ game, show, detail }: Frame) {
    open = true;
    next = 1.7;
    const best = game.players[game.winner ?? 0]!;
    ranking = [...game.players].sort((a, b) => b.score - a.score || a.id - b.id);
    if (!show!.cup) ranking = [best, ...ranking.filter((p) => p !== best)];
    const lead = ranking[0]!;
    center.set(lead.x, ground(lead.x, lead.z), lead.z);
    // The podium stands level on the highest grass under it.
    if (show!.cup)
      for (const x of [-2.6, 0, 2.6])
        for (const z of [-1.1, 1.2]) center.y = Math.max(center.y, ground(lead.x + x, lead.z + z));
    const rain = paper.batch,
      pieces = Math.round(PAPERS * (0.4 + 0.6 * detail.density));
    const colors = [GOLD, "#ffffff", lead.color, teams[lead.team]?.accent ?? "#ffffff", "#ff5a8c", "#35e0f2"];
    rain.begin();
    for (let i = 0; i < pieces; i++) {
      const a = i * 2.39996,
        r = 0.8 + 4.6 * Math.sqrt((i + 0.5) / pieces);
      // Behind everybody on stage, so that no paper flies before a face.
      spot.position.set(center.x + Math.sin(a) * r * 1.3, center.y, center.z - 5.6 + Math.cos(a) * r * 0.45);
      spot.rotation.set(0, 0, 0);
      spot.scale.setScalar(1);
      spot.updateMatrix();
      rain.add(spot.matrix, swatch(colors[i % colors.length]!), (i + 0.5) / pieces);
    }
    rain.end();
  }

  /** The dark round contact under everybody who stands on something. */
  const contact = (x: number, z: number, height: number) =>
    kit.hoops.ring(x, z, 0.62, 0.62, swatch("#0c2a26"), 0.4, 1, 0, height + 0.04);

  function pose(actor: Actor | undefined, x: number, z: number, height: number, name: "cheer" | "wave" | "clap" | "trophy", age: number, calm: boolean) {
    if (!actor) return;
    const wx = center.x + x,
      wz = center.z + z;
    actor.stand(wx, (height ? center.y : ground(wx, wz)) + height, wz, Math.PI + Math.atan2(x * 0.12, 1));
    actor.act(name, age, calm);
    contact(wx, wz, height);
  }

  function firework(age: number, lead: Player) {
    if (age < next) return;
    next = age + 0.85;
    const turn = Math.random() - 0.62,
      x = center.x + turn * 17,
      z = center.z - 15 - Math.random() * 6,
      y = center.y + 8.5 + Math.random() * 4.5;
    const color = [GOLD, lead.color, "#ff5a8c", "#6ff0ff"][Math.floor(Math.random() * 4)]!;
    fx.shell(star, x, y, z, color, 26, 14, 1.7, { time: 1.6 });
    fx.shell(star, x, y, z, "#fff6d6", 12, 7, 1.1, { time: 1.1 });
    fx.glow(x, y, z, 14, color, { time: 0.8, opacity: 0.55 });
  }

  /** A cup comes down on a ray of light, into the raised hands. */
  function prize(holder: Actor | undefined, age: number, calm: boolean) {
    if (!holder) return;
    holder.grip(palms);
    const wait = calm ? 0 : 1 - ease((age - 0.5) / 1.1);
    spot.position.set(palms.x, palms.y - 0.02 + wait * 5, palms.z);
    spot.rotation.set(0, calm ? 0 : wait * 9 + Math.sin(age * 1.3) * 0.12, 0);
    spot.scale.setScalar(0.9);
    spot.updateMatrix();
    trophy.add(spot.matrix);
    kit.lights.glow(palms.x, spot.position.y + 0.9, palms.z, 3.4, swatch("#ffdf7a"), 0.5, -0.7);
    if (calm) return;
    const shine = 0.5 + 0.5 * Math.sin(age * 2.6);
    kit.cards.face(glint, palms.x + 0.32, spot.position.y + 1.05, palms.z, 0.35 + shine * 0.45, undefined, 1, age, 0.6);
  }

  function ceremony(frame: Frame, actors: readonly Actor[]) {
    const { game, reduce, show } = frame,
      { cup, age } = show!;
    const you = game.players[0]!,
      lead = ranking[0]!,
      rise = reduce ? 1 : spring(age / 0.55);
    let extra = 0;
    for (const b of models) b.begin();
    if (cup) {
      spot.position.copy(center);
      spot.rotation.set(0, 0, 0);
      spot.scale.set(1, Math.max(0.01, rise), 1);
      spot.updateMatrix();
      foot.add(spot.matrix);
      for (let i = 0; i < 3; i++) {
        const p = ranking[i]!,
          x = PLACE[i]!;
        // Equal scores share a place: the same step, number and prize.
        let place = i;
        while (place && ranking[place - 1]!.score === p.score) place--;
        const top = STEP[place]! * rise;
        spot.position.set(center.x + x, center.y + top - STEP[0] * rise, center.z);
        spot.rotation.set(0, 0, 0);
        spot.scale.set(1, Math.max(0.01, rise), 1);
        spot.updateMatrix();
        podium.add(spot.matrix, swatch(TOP[place]!));
        pose(actors[p.id], x, 0, top + 0.08 * rise, place === 0 ? "trophy" : place === 1 ? "clap" : "wave", age, reduce);
        kit.cards.face(BADGE[place]!, center.x + x, center.y + Math.max(0.42, STEP[place]! * 0.55) * rise, center.z + 0.92, 0.62, undefined, 1, 0, 0.1);
        if (place === 0) prize(actors[p.id], age, reduce);
      }
      if (ranking.indexOf(you) > 2) pose(actors[0], -3.05, 0.75, 0, age % 5 < 3 ? "clap" : "cheer", age, reduce);
      if (!reduce) firework(age, lead);
      extra = 3;
    } else {
      pose(actors[lead.id], 0, 0, 0, age % 6 < 4.2 ? "cheer" : "wave", age, reduce);
      if (lead !== you) pose(actors[0], -1.75, 0.55, 0, age % 5 < 3 ? "clap" : "cheer", age, reduce);
      extra = 1;
    }
    // Friends in the back: nobody stays sad.
    const back = cup
      ? [[-3.9, -2], [3.5, -1.9]]
      : [[-2.4, -1.9], [1.75, -1.7], [-0.7, -2.7], [3.2, -2.6]];
    let at = 0;
    for (let i = extra; i < ranking.length && at < back.length; i++) {
      const p = ranking[i]!;
      if (p === you) continue;
      const [x, z] = back[at]!;
      pose(actors[p.id], x!, z!, 0, at % 2 ? "cheer" : "clap", age + at * 0.3, reduce);
      at++;
    }
    kit.lights.column(center.x, center.y, center.z - 0.9, cup ? 5 : 4, 13, swatch("#ffb03e"), 0.3 * Math.min(1, age * 1.5 + (reduce ? 1 : 0)));
    kit.lights.pool(center.x, center.y + 0.1, center.z, cup ? 11 : 6.5, swatch("#ffa83a"), 0.45);
    paper.time.value = reduce ? 30 : age;
    for (const b of models) b.end();
  }

  return {
    /** Speed of the simulation: 1, or slow for a short time after a knockout
     * by player 0. A chain of hits slows the match only once. */
    tempo(): number {
      if (since >= SLOW_TIME) return 1;
      return since < 0.09 ? 0.2 : 0.2 + 0.8 * ease((since - 0.09) / (SLOW_TIME - 0.09));
    },
    /** The follow camera is already placed. In the show it glides around the
     * winner, who stands in the free left part next to the results. */
    begin(frame: Frame) {
      const { camera, show, reduce, width, height } = frame;
      if (!show) {
        if (open) calmDown();
        if (camera.view?.enabled) camera.clearViewOffset();
        return;
      }
      if (!open) start(frame);
      frame.hero = ranking[0]!;
      const beside = width >= 900 && height >= 540,
        room = beside ? 0.42 : 1,
        aspect = width / Math.max(1, height);
      const wide = show.cup ? 8 : 5.2,
        tall = show.cup ? 5.6 : 4.2,
        near = Math.max(wide / (room * aspect), tall) / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      const { age } = show,
        settle = reduce ? 1 : ease(age / 3.2);
      base = reduce ? 0.06 : (1 - settle) * 0.75 + Math.sin(age * 0.32) * 0.13;
      const reach = near * (1.25 - 0.25 * settle),
        aim = center.y + (show.cup ? 2.05 : 1.3),
        side = show.cup ? -0.62 : -0.65;
      goal.position.set(center.x + side + Math.sin(base) * reach, 0, center.z + Math.cos(base) * reach);
      goal.position.y = Math.max(aim + reach * 0.07, ground(goal.position.x, goal.position.z) + 0.8);
      goal.lookAt(center.x + side, aim, center.z);
      const k = reduce ? 1 : ease(age / 1.1);
      camera.position.lerp(goal.position, k);
      camera.quaternion.slerp(goal.quaternion, k);
      camera.setViewOffset(width, height, beside ? 0.29 * width * k : 0, 0, width, height);
      camera.updateMatrixWorld();
    },
    /** The players are posed. Put everybody on stage. */
    draw(frame: Frame, actors: readonly Actor[]) {
      since += Math.max(0, frame.dt);
      if (frame.show) {
        ceremony(frame, actors);
        return;
      }
      if (since > SLOW_REST && frame.game.events.some((e) => e.kind === "out" && e.source === 0 && e.player !== 0)) since = 0;
    },
    /** A new round starts. */
    reset() {
      since = 99;
      calmDown();
    },
    dispose() {},
  };
}

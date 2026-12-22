import test from "node:test";
import assert from "node:assert/strict";
import {
  aim,
  aimGuide,
  createGame,
  cupLeader,
  goalAt,
  nextSkill,
  step,
  usePower,
} from "../src/game.ts";
import type { Difficulty, Game, Input } from "../src/game.ts";
import { rivalTarget } from "../src/game/aiming.ts";
import { chaseSpin, turnRate } from "../src/motion.ts";
import { habits } from "../src/game/skill.ts";

const idle: Input = { x: 0, z: 0, kick: false, chase: false };
const levels: Difficulty[] = ["easy", "medium", "hard"];
const TICK = 1 / 90;

/** Repeatable cups: everything random in the simulation starts from Math.random. */
function seeded<T>(seed: number, build: () => T): T {
  const original = Math.random;
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return build();
  } finally {
    Math.random = original;
  }
}
/** Player 0 and one rival on an empty pitch. */
function duel(level: Difficulty = "easy", round = 1): Game {
  const g = seeded(4, () => createGame(round, undefined, 0, level));
  g.goal = null;
  g.goals = [];
  g.pickups = [];
  for (const p of g.players.slice(2)) p.alive = false;
  Object.assign(g.players[0], { x: 0, z: 30 });
  Object.assign(g.players[1], { x: 0, z: 18, freeze: 1000 });
  return g;
}
/** Keep the rival running sideways at a steady pace. */
function runAcross(g: Game, speed: number, seconds: number, input = idle) {
  const q = g.players[1];
  for (let t = 0; t < seconds - 1e-9 && q.alive; t += TICK) {
    q.x += speed * TICK;
    step(g, t === 0 ? input : { ...input, kick: false }, TICK);
  }
}
function approachShot(yaw: number, z = 18, speed = 4) {
  const g = duel(),
    q = g.players[1];
  q.z = z;
  q.x = -speed;
  g.yaw = yaw;
  runAcross(g, speed, 1);
  return g;
}
const angle = (v: { x: number; z: number }) => Math.atan2(v.x, -v.z);

test("aiming ahead of a runner is kept, and beats aiming at the runner", () => {
  const meet = angle(aimGuide(approachShot(0.6)));
  assert.ok(meet > 0.15 && meet < 0.35, `meeting point at ${meet}`);
  // Between the runner and the meeting point the child's own aim stands.
  for (const yaw of [0.05, 0.12, meet - 0.01, meet + 0.02])
    assert.ok(Math.abs(angle(aim(approachShot(yaw))) - yaw) < 1e-6);
  // Behind the runner bends to the runner. Far ahead bends back to the meeting point.
  assert.ok(Math.abs(angle(aim(approachShot(-0.4)))) < 0.02);
  assert.ok(Math.abs(angle(aim(approachShot(0.5))) - meet) < 0.02);

  const shoot = (yaw: number) => {
    const g = approachShot(yaw);
    runAcross(g, 4, 1.5, { ...idle, kick: true });
    return !g.players[1].alive;
  };
  assert.equal(shoot(meet), true, "leading the runner hits");
  assert.equal(shoot(0.6), true, "a generous lead is still helped");
  assert.equal(shoot(0), false, "aiming at the runner is late at this distance");
});

test("a shot already lined up on a rival is never bent to a nearer one beside it", () => {
  const g = duel();
  Object.assign(g.players[2], { alive: true, x: 3, z: 22, freeze: 1000 });
  Object.assign(g.players[1], { x: 0, z: 14 });
  assert.deepEqual(aim(g), { x: 0, z: -1 });
  assert.equal(aimGuide(g).target, 1);
  g.yaw = 0.2;
  assert.equal(aimGuide(g).target, 2, "off the line, the nearest rival gets help");
});

test("the aim guide agrees with the kick and says when it would hit", () => {
  const g = approachShot(0.6);
  const guide = aimGuide(g),
    { x, z } = aim(g);
  assert.deepEqual({ x: guide.x, z: guide.z }, { x, z });
  assert.equal(guide.target, 1);
  assert.ok(guide.ahead!.x > g.players[1].x + 1);
  assert.equal(guide.ready, true);
  assert.equal(aimGuide(approachShot(0)).ready, false, "this kick would be late");

  const still = duel();
  assert.equal(aimGuide(still).ready, true);
  assert.equal(aimGuide(still).ahead, null);
  still.players[1].shield = true;
  assert.equal(aimGuide(still).ready, false, "a shield would stop it");
  still.players[1].shield = false;
  still.players[0].ball = null;
  assert.equal(aimGuide(still).ready, false, "no ball, no kick");
  still.players[1].z = -20;
  assert.deepEqual(aimGuide(still), {
    x: 0, z: -1, target: null, ahead: null, ready: false,
  });
});

test("the first sky crate lands near the player by 12 seconds, in a clear place", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = seeded(seed, () => createGame(1 + (seed % 3), undefined, 0, "easy"));
    g.players[0].armor = 1000;
    let shown = Infinity,
      landed = Infinity;
    while (g.time < 14 && landed === Infinity) {
      step(g, { ...idle, z: seed % 2 ? -1 : 0 }, 1 / 60);
      for (const e of g.events.filter((e) => e.kind === "crate")) {
        assert.equal(e.text, "");
        if (e.source !== 1) {
          shown = g.time;
          assert.ok(Math.hypot(e.x - g.players[0].x, e.z - g.players[0].z) < 23);
        } else {
          landed = g.time;
          const near = (item: { x: number; z: number }) =>
            Math.hypot(item.x - e.x, item.z - e.z);
          const gifts = g.pickups.filter(
            (item) => item.kind === "gift" && Math.abs(near(item) - 2.1) < 0.01,
          );
          // Somebody close by, or with a magnet, may collect one at once.
          const taken = g.events.filter((e) => e.kind === "pickup").length;
          assert.ok(gifts.length + taken >= 3, `${gifts.length} gifts`);
          assert.equal(goalAt(g, e), undefined);
          assert.ok(Math.hypot(e.x, e.z) < g.radius - 5);
          assert.ok(g.pickups.every((item) => item.kind !== "trap" || near(item) > 4));
          assert.equal(g.crates.length, 0);
        }
      }
      g.events.length = 0;
    }
    assert.ok(shown >= 6 && shown <= 7.5, `shown at ${shown}`);
    assert.ok(landed <= 12.8, `landed at ${landed}`);
  }
});

test("crates keep a rhythm, hurry after a dull stretch and stop before the showdown", () => {
  const times = (busy: boolean) => {
    const g = duel();
    g.players[0].armor = 1000;
    const seen: number[] = [];
    while (g.time < 95 && g.winner === null) {
      // Something happening beside the player every second counts as a busy city.
      step(g, idle, 1 / 30);
      if (g.events.some((e) => e.kind === "crate" && e.source !== 1)) seen.push(g.time);
      g.events.length = 0;
      g.cars = [];
      g.shots = [];
      if (busy) {
        g.players[0].ball ??= 0;
        g.balls[0].holder = 0;
        step(g, { ...idle, kick: true }, 0.001);
      }
    }
    return seen;
  };
  const busy = times(true),
    dull = times(false);
  assert.ok(busy[1] - busy[0] >= 14.5, `${busy}`);
  assert.ok(dull[1] - dull[0] < 10.5 && dull[1] - dull[0] > 8.9, `${dull}`);
  assert.ok(dull.at(-1)! < 75, "no presents in the showdown");
});

test("the crown goes to the only living leader and draws rivals after the opening", () => {
  const g = duel("easy", 2);
  for (const p of g.players) p.alive = true;
  assert.equal(cupLeader(g), null, "nobody has scored");
  g.players[5].score = 4;
  g.players[6].score = 4;
  assert.equal(cupLeader(g), null, "a tie has no crown");
  g.players[7].score = 6;
  assert.equal(cupLeader(g), 7);
  g.players[7].alive = false;
  g.players[6].score = 5;
  assert.equal(cupLeader(g), 6, "the crown passes on");
  g.round = 1;
  assert.equal(cupLeader(g), null, "no crown in the first city");

  g.round = 2;
  g.players.forEach((p) => Object.assign(p, { x: 90, z: 0 }));
  const hunter = Object.assign(g.players[1], { x: 0, z: 0 });
  Object.assign(g.players[0], { x: 10, z: 0 });
  Object.assign(g.players[2], { x: 9, z: 0 });
  Object.assign(g.players[6], { x: 14, z: 0 });
  g.time = 20;
  assert.equal(rivalTarget(g, hunter)!.id, 6, "the leader is worth a detour");
  g.players[6].alive = false;
  assert.equal(rivalTarget(g, hunter)!.id, 2, "a child far behind is not hunted");
  g.time = 10;
  g.players[6].alive = true;
  assert.equal(rivalTarget(g, hunter)!.id, 2, "the opening ignores the crown");
});

/** A rival about to kick at the child. */
function swinging(level: Difficulty = "easy") {
  const g = duel(level),
    q = g.players[1];
  q.freeze = 0;
  g.time = 20;
  for (let i = 0; i < 90 * 20 && !q.windupDir; i++) {
    g.cars = [];
    g.shots = [];
    step(g, idle, TICK);
  }
  assert.ok(q.windupDir, "the rival winds up");
  return { g, q };
}
test("every rival kick follows the same half-second swing with its direction locked", () => {
  for (const level of levels) {
    const { g, q } = swinging(level),
      locked = { ...q.windupDir! },
      start = { x: q.x, z: q.z };
    let time = 0;
    while (q.windupDir) {
      g.players[0].x += 3 * TICK; // Running away does not turn the shot.
      step(g, idle, TICK);
      time += TICK;
    }
    assert.ok(time > 0.45 && time < 0.55, `${level}: ${time}`);
    assert.deepEqual({ x: q.x, z: q.z }, start);
    const ball = g.balls.find((b) => b.owner === 1 && b.hot)!;
    const speed = Math.hypot(ball.vx, ball.vz);
    assert.ok(Math.abs(ball.vx / speed - locked.x) < 1e-6);
    assert.equal(q.windup, 0);
  }
  // The child's own kick has no swing to wait for.
  const g = duel();
  step(g, { ...idle, kick: true }, TICK);
  assert.equal(g.balls[0].hot, true);
  assert.equal(g.players[0].windup, 0);
});
test("losing the ball, a freeze, a knockout and a goal each cancel the swing", () => {
  const cancels: ((g: Game) => void)[] = [
    (g) => {
      g.players[1].ball = null;
      g.balls[1].holder = null;
    },
    (g) => {
      g.players[0].energy = 3;
      assert.equal(usePower(g, "pulse"), true);
    },
    (g) => {
      g.players[2].alive = true;
      g.players[0].energy = 6;
      assert.equal(usePower(g, "lightning", [1]), true);
    },
    (g) => {
      const { x, z } = g.players[1];
      g.goal = { x, z, remaining: 5 };
      g.goals = [g.goal];
    },
  ];
  for (const cancel of cancels) {
    const { g, q } = swinging();
    cancel(g);
    g.events.length = 0;
    step(g, idle, TICK);
    assert.equal(q.windup, 0);
    assert.equal(q.windupDir, null);
    assert.ok(!g.events.some((e) => e.kind === "kick" && e.player === 1));
  }
});

test("a rival behind the camera or at arm's length finds a fair spot before kicking", () => {
  for (const [x, z] of [[0, 42], [-14, 33], [0, 28]]) {
    const g = duel("easy"),
      me = g.players[0],
      q = Object.assign(g.players[1], { x, z, freeze: 0 });
    g.time = 20;
    g.pickups = [];
    let waited = 0;
    while (!q.windupDir && waited < 20) {
      g.cars = [];
      g.shots = [];
      step(g, idle, TICK);
      Object.assign(me, { x: 0, z: 30 });
      waited += TICK;
    }
    const gap = Math.hypot(q.x - me.x, q.z - me.z);
    assert.ok(waited < 20, "it does not wait forever");
    assert.ok(gap > 4, `kicked from ${gap}`);
  }
});

test("rival skill stays inside its level and follows the child's results", () => {
  const middle = levels.map((level) => habits(level, 0.5));
  for (const key of ["reaction", "cadence", "error", "patience"] as const) {
    assert.ok(middle[0][key] > middle[1][key] && middle[1][key] > middle[2][key]);
    for (const [i, level] of levels.entries()) {
      const soft = habits(level, 0)[key],
        sharp = habits(level, 1)[key];
      assert.ok(soft > middle[i][key] && middle[i][key] > sharp);
      if (i > 0) assert.ok(soft < middle[i - 1][key], "never as mild as the level below");
      if (i < 2) assert.ok(sharp > middle[i + 1][key], "never as sharp as the level above");
    }
  }
  const finish = (time: number, survive: boolean) => {
    const g = seeded(3, () => createGame(1, undefined, 0, "medium"));
    g.time = time;
    if (survive) {
      for (const p of g.players.slice(1)) p.alive = false;
    } else {
      const me = g.players[0];
      g.pickups = [{ x: me.x, z: me.z, kind: "trap", arm: 0 }];
    }
    step(g, idle, TICK);
    assert.equal(g.players[0].alive, survive);
    return g;
  };
  const early = finish(15, false),
    won = finish(70, true);
  assert.equal(early.skill, 0.5);
  assert.ok(nextSkill(early) <= 0.15 + 1e-9, "an early knockout makes the next city easier");
  assert.ok(nextSkill(won) > 0.5);
  const winner = seeded(3, () => createGame(1, undefined, 0, "medium"));
  winner.time = 60;
  for (const p of winner.players.slice(3)) p.alive = false;
  winner.players[0].energy = 6;
  assert.equal(usePower(winner, "lightning", [1, 2]), true);
  assert.equal(winner.winner, 0);
  assert.equal(nextSkill(winner), 1, "a clear win raises it at once");
  assert.equal(createGame(2, early).skill, nextSkill(early));
  assert.equal(createGame(1, undefined, 0, "easy", nextSkill(won)).skill, nextSkill(won));
  assert.equal(createGame(1).skill, 0.5);
  assert.equal(createGame(1, undefined, 0, "easy", 9).skill, 1);
  assert.equal(createGame(1, undefined, 0, "easy", NaN).skill, 0.5);
});

test("the field closes faster once the child is out, and contact still decides", () => {
  const g = duel();
  for (const p of g.players) p.alive = true;
  g.time = 40;
  step(g, idle, TICK);
  const closing = (seconds: number) => {
    const from = g.radius;
    for (let t = 0; t < seconds; t += TICK) step(g, idle, TICK);
    return from - g.radius;
  };
  g.players.forEach((p) => (p.armor = 1000));
  const before = closing(1);
  Object.assign(g.players[0], { armor: 0 });
  g.pickups = [{ x: g.players[0].x, z: g.players[0].z, kind: "trap", arm: 0 }];
  step(g, idle, TICK);
  assert.equal(g.players[0].alive, false);
  assert.ok(closing(1) > before * 4);
  // Nobody is removed by a clock: guarded survivors outlast the whole schedule.
  while (g.time < 80) step(g, idle, 1 / 30);
  assert.equal(g.radius, 7);
  assert.equal(g.players.filter((p) => p.alive).length, 15);
  assert.equal(g.winner, null);
});

test("steering has a soft center and a chase turns quickly without a jerk", () => {
  assert.ok(Math.abs(turnRate(1) - 1.8) < 1e-9);
  assert.ok(turnRate(0.2) < 0.3, "small corrections stay as gentle as before");
  for (let x = 0; x < 1; x += 0.05) {
    assert.equal(turnRate(-x), -turnRate(x));
    assert.ok(turnRate(x + 0.05) > turnRate(x));
  }
  const g = duel(),
    me = g.players[0];
  me.ball = null;
  Object.assign(g.balls[0], { x: 0.01, z: 38, holder: null, owner: null });
  let previous = 0,
    fastest = 0,
    time = 0;
  while (me.ball === null && time < 4) {
    const yaw = g.yaw;
    step(g, { ...idle, chase: true }, TICK);
    const spin = Math.atan2(Math.sin(g.yaw - yaw), Math.cos(g.yaw - yaw)) / TICK;
    if (me.ball === null) {
      assert.ok(Math.abs(spin - previous) < 0.4, `jerk from ${previous} to ${spin}`);
      previous = spin;
    }
    fastest = Math.max(fastest, Math.abs(spin));
    time += TICK;
  }
  assert.ok(fastest > 3.5 && fastest < 4.01, `${fastest}`);
  assert.ok(time < 2.1, `a ball 8 units behind took ${time} s`);
  assert.ok(Math.abs(chaseSpin(0, 0.1, 1)) < 0.7, "the turn eases out");
});
test("the same seed and inputs repeat a cup exactly, and every city ends", () => {
  const play = (seed: number, level: Difficulty) =>
    seeded(seed, () => {
      const lines: string[] = [];
      let g: Game | undefined;
      for (let round = 1; round <= 2; round++) {
        g = createGame(round, g, 0, level);
        for (let frame = 0; g.winner === null; frame++) {
          assert.ok(g.time < 180, `city ${round} of seed ${seed} does not end`);
          const turn = Math.sin(frame / 40 + seed);
          step(g, { x: turn, z: -1, kick: frame % 50 === 0, chase: false }, 1 / 60);
          if (frame % 200 === 0) usePower(g, "shield");
          if (frame % 60 === 0) lines.push(JSON.stringify(g));
          g.events.length = 0;
        }
        lines.push(JSON.stringify(g));
      }
      return lines;
    });
  const first = play(11, "medium");
  assert.deepEqual(play(11, "medium"), first);
  assert.notDeepEqual(play(12, "hard").at(-1), first.at(-1));
});

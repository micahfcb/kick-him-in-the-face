import { cities, teams } from "../cities.ts";
import { arenaRadius } from "../field.ts";
import { clamp, direction, distance } from "./geometry.ts";
import { habits, nextSkill, START_SKILL } from "./skill.ts";
import { random, state } from "./state.ts";
import type { Ball, Difficulty, Game, Pickup, Player } from "./types.ts";

export function createGame(
  round = 1,
  previous?: Game,
  team = 0,
  difficulty: Difficulty = "easy",
  skill = START_SKILL,
): Game {
  // Two staggered rings leave shooting lanes and room to learn at kickoff.
  const positions = [
    [0, 66],
    ...Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI / 2 + ((i + 1) * Math.PI * 2) / 10;
      return [Math.cos(angle) * 78, Math.sin(angle) * 78];
    }),
    ...Array.from({ length: 6 }, (_, i) => {
      const angle = (i * Math.PI) / 3;
      return [Math.cos(angle) * 32, Math.sin(angle) * 32];
    }),
  ];
  const carried = round > 1 ? previous : undefined;
  team = Number.isInteger(team) && teams[team] ? team : 0;
  // Sample team identity independently of the three host cities. Favor distinct kits.
  const roster = [team];
  const available = teams.map((_, i) => i).filter((i) => i !== team);
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  const rgb = (color: string) =>
    [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  while (roster.length < positions.length) {
    const ranked = available
      .map((id) => {
        const color = rgb(teams[id].color);
        const contrast = Math.min(
          ...roster.map((other) =>
            Math.hypot(...color.map((v, i) => v - rgb(teams[other].color)[i])),
          ),
        );
        return { id, contrast };
      })
      .sort((a, b) => b.contrast - a.contrast);
    const best =
      ranked[Math.floor(Math.random() * Math.min(5, ranked.length))].id;
    roster.push(best);
    available.splice(available.indexOf(best), 1);
  }
  const players = positions.map(([x, z], id): Player => ({
    id,
    team: carried?.players[id]?.team ?? roster[id],
    name: teams[carried?.players[id]?.team ?? roster[id]].name,
    color: teams[carried?.players[id]?.team ?? roster[id]].color,
    magnet: 0,
    ghost: 0,
    armor: 0,
    grow: 0,
    shrink: 0,
    x,
    z,
    dx: 0,
    dz: id === 0 ? -1 : z > 0 ? -1 : 1,
    moving: false,
    alive: true,
    score: carried?.players[id]?.score ?? 0,
    roundStartScore: carried?.players[id]?.score ?? 0,
    energy: 0,
    ball: id,
    shield: false,
    speed: 0,
    freeze: 0,
    armed: null,
    windup: 0,
    windupDir: null,
  }));
  const balls = players.map((p): Ball => ({
    x: p.x + p.dx * 0.9,
    z: p.z + p.dz * 0.9,
    vx: 0,
    vz: 0,
    owner: p.id,
    holder: p.id,
    hot: false,
    giant: false,
  }));
  const g: Game = {
    difficulty: carried?.difficulty ?? difficulty,
    skill: carried
      ? nextSkill(carried)
      : clamp(Number.isFinite(skill) ? skill : START_SKILL, 0, 1),
    goal: { x: 80, z: 58, remaining: 0 },
    goals: [],
    flights: [],
    shots: [],
    beams: [],
    minis: [],
    slow: 0,
    round,
    watch: 0,
    ice: 0,
    route: carried?.route.slice() ?? [],
    radius: arenaRadius,
    yaw: 0,
    time: 0,
    players,
    balls,
    cars: [],
    crates: [],
    pickups: [{ x: 1.4, z: 58, kind: "gift" }],
    events: [],
    winner: null,
    cause: "",
  };
  g.goals = [
    g.goal!,
    { x: -83, z: -43, remaining: 0 },
    { x: 30, z: -88, remaining: 0 },
  ];
  // Every rival gets the same nearby opening opportunity as the home player.
  for (const p of players.slice(1)) {
    const inward = direction(-p.x, -p.z);
    g.pickups.push({
      x: p.x + inward.x * 8,
      z: p.z + inward.z * 8,
      kind: "gift",
    });
  }
  const s = state(g);
  for (let x = -88; x <= 88; x += 17)
    for (let z = -88; z <= 88; z += 17) {
      if (
        Math.hypot(x, z) > arenaRadius - 6 ||
        players.some((p) => distance({ x, z }, p) < (p.id === 0 ? 12 : 5))
      )
        continue;
      if (random(g) < 0.25) continue;
      // More gifts reward moving across the field.
      const offset = () => (random(g) < 0.5 ? -1 : 1) * (1.6 + random(g) * 2.2);
      const item: Pickup = { x: x + offset(), z: z + offset(), kind: "gift" };
      if (g.pickups.every((other) => distance(item, other) >= 3.2))
        g.pickups.push(item);
    }
  if (!g.route.length) {
    const indices = cities.map((_, index) => index);
    for (let index = indices.length - 1; index > 0; index--) {
      const other = Math.floor(random(g) * (index + 1));
      [indices[index], indices[other]] = [indices[other], indices[index]];
    }
    g.route = indices.slice(0, 3);
  }
  // Gentler rivals also take longer before their first kick.
  const settling = Math.max(4.8, habits(g.difficulty, g.skill).cadence * 0.85);
  s.think = players.map((p) =>
    p.id === 0 ? 0 : settling - (clamp(g.round, 1, 3) - 1) * 1.1 + random(g) * 3.6,
  );
  return g;
}

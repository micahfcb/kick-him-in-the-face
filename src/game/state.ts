import type { Ball, Game, GameEvent, Player } from "./types.ts";

/** Private bookkeeping for a round. It is seeded from Math.random on first use. */
type State = {
  rng: number;
  think: number[];
  immunity: number[];
  ages: number[];
  nextGift: number;
  nextCar: number;
  carSpawns: number;
  nextFlight: number;
  refillAt: number[];
  refillOrigin: ({ x: number; z: number } | null)[];
  observe: number[];
  spend: number[];
  plans: { x: number; z: number }[];
  ringDelayed: boolean;
  drive: number;
  /** Current turning speed of a chase. */
  spin: number;
  /** Where the thumb was when the chase began, or null between chases. */
  chaseFrom: { x: number; z: number } | null;
  /** The ball that Chase goes to, the side on which it passes a danger, and
   * the heading of an escape. */
  chaseBall: Ball | null;
  chaseSide: number;
  chaseExit: number | null;
  /** Extra seconds on the closing clock once player 0 is out. */
  rush: number;
  /** Player 0 in this city: time of the knockout, and rivals knocked out. */
  outAt: number | null;
  knockouts: number;
  lastAction: number;
  nextCrate: number;
  lastCrate: number | null;
};
const states = new WeakMap<Game, State>();

export function state(g: Game): State {
  let s = states.get(g);
  if (!s) {
    s = {
      rng: (Math.random() * 0xffffffff) >>> 0 || 1,
      think: g.players.map(() => 1),
      immunity: g.players.map(() => 0),
      ages: g.balls.map(() => 0),
      nextGift: 5,
      nextCar: 14,
      carSpawns: 0,
      nextFlight: 8,
      refillAt: g.players.map(() => 0),
      refillOrigin: g.players.map(() => null),
      observe: g.players.map(() => 0),
      spend: g.players.map((p) => 1.5 + p.id * 0.3),
      plans: g.players.map(() => ({ x: 0, z: 0 })),
      ringDelayed: false,
      drive: 0,
      spin: 0,
      chaseFrom: null,
      chaseBall: null,
      chaseSide: 0,
      chaseExit: null,
      rush: 0,
      outAt: null,
      knockouts: 0,
      lastAction: 0,
      nextCrate: 6.5,
      lastCrate: null,
    };
    states.set(g, s);
  }
  return s;
}

/** How much faster the city draws to its end while the child only watches. */
export const watchPace = (g: Game) => (g.players[0].alive ? 1 : 10);

/** The clock of the final showdown. It runs ahead once player 0 is out. */
export const closing = (g: Game) => g.time + state(g).rush;

export function random(g: Game): number {
  const s = state(g);
  s.rng ^= s.rng << 13;
  s.rng ^= s.rng >>> 17;
  s.rng ^= s.rng << 5;
  return (s.rng >>> 0) / 4294967296;
}

export function emit(
  g: Game,
  kind: GameEvent["kind"],
  p: Player,
  text = "",
  source?: number,
) {
  g.events.push({
    kind,
    x: p.x,
    z: p.z,
    player: p.id,
    text: p.id === 0 || kind === "out" ? text : "",
    source,
  });
}

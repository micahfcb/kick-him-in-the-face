import { placementBonus } from "../game.ts";
import type { Game } from "../game.ts";
import type { Tally } from "../loop/tally.ts";

export const placeLabel = (place: number) =>
  ["1st", "2nd", "3rd"][place - 1] ?? place + "th";

/** Standings order, shared places and what this round earned. */
export function cupStandings(g: Game) {
  const me = g.players[0];
  const rows = [...g.players].sort((a, b) => b.score - a.score || a.id - b.id);
  const placeOf = (score: number) =>
    1 + rows.filter((p) => p.score > score).length;
  const gain = me.score - me.roundStartScore;
  const bonus = placementBonus(me.place ?? 0);
  return {
    rows: rows.map((player) => ({ player, place: placeOf(player.score) })),
    place: placeOf(me.score),
    tied: rows.some((p) => p.id !== 0 && p.score === me.score),
    champions: rows.filter((p) => p.score === rows[0].score),
    gain,
    bonus,
    hits: gain - bonus,
  };
}

/** The race shows the top three and the player, from the leader down. */
export function cupRace(g: Game) {
  const { rows } = cupStandings(g);
  const shown = rows.filter((row, i) => i < 3 || row.player.id === 0);
  const best = Math.max(1, rows[0].player.score);
  return shown.map(({ player, place }) => ({
    player,
    place,
    from: Math.min(player.score, player.roundStartScore) / best,
    to: player.score / best,
  }));
}

export type Honor = {
  kind: "cup" | "podium" | "best" | "knockouts" | "round";
  text: string;
  /** For the voice: at most five words. */
  spoken: string;
  place?: number;
};

/**
 * Everything worth celebrating after the third city, best first. Each one is
 * true, and there is always at least one.
 */
export function honors(g: Game, tally: Tally, bestBefore: number): Honor[] {
  const { place, champions } = cupStandings(g);
  const { score } = g.players[0];
  const list: Honor[] = [];
  if (place === 1)
    list.push(
      champions.length === 1
        ? { kind: "cup", text: "You won the cup!", spoken: "You won the cup!" }
        : { kind: "cup", text: "Shared cup!", spoken: "You share the cup!" },
    );
  else if (place <= 3)
    list.push({
      kind: "podium",
      place,
      text: `${placeLabel(place)} in the cup!`,
      spoken: `${placeLabel(place)} place! Great job!`,
    });
  if (score > bestBefore)
    list.push({ kind: "best", text: "New best!", spoken: "Your new best score!" });
  const mine = tally.cup.get(0) ?? 0;
  if (mine > 0 && mine >= Math.max(...tally.cup.values()))
    list.push({
      kind: "knockouts",
      text: "Most knockouts!",
      spoken: "Most knockouts! Wow!",
    });
  if (!list.length)
    list.push(
      mine > 0
        ? {
            kind: "knockouts",
            text: `${mine} ${mine === 1 ? "knockout" : "knockouts"}!`,
            spoken: `${mine} ${mine === 1 ? "knockout" : "knockouts"}! Nice!`,
          }
        : {
            kind: "round",
            text: "3 cities played!",
            spoken: "You played three cities!",
          },
    );
  return list;
}

/** The heading after a round. A child who went out early gets true praise. */
export function roundPraise(g: Game, tally: Tally) {
  const place = g.players[0].place ?? g.players.length;
  const beaten = g.players.length - place;
  if (g.winner === 0) return { text: "Round won!", place: 1, beaten };
  const text =
    place <= 3
      ? `${placeLabel(place)} place!`
      : tally.knockouts > 0
        ? "Nice shooting!"
        : beaten > 0
          ? "Good run!"
          : "Good try!";
  return { text, place, beaten };
}

/** What the voice says when the results appear. */
export function resultLine(g: Game, tally: Tally, bestBefore: number) {
  if (g.round === 3) return honors(g, tally, bestBefore)[0].spoken;
  if (g.winner === 0) return "You won the round!";
  const { text, place } = roundPraise(g, tally);
  return `${text} ${place <= 3 ? "Great job!" : "Next city!"}`;
}

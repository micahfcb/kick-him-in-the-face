import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { cities, teams } from "../cities.ts";
import type { Game } from "../game.ts";
import { CompactJersey } from "../Jersey.tsx";
import type { Tally } from "../loop/tally.ts";
import { SportsIcon } from "../SportsIcon.tsx";
import { Icon } from "./Icon.tsx";
import { CarPicture, CupPicture, FinishFlag, Medal, Star } from "./pictures.tsx";
import { cupRace, cupStandings, honors, placeLabel, roundPraise } from "./resultFacts.ts";
import type { Honor } from "./resultFacts.ts";

/** Milliseconds until a picture arrives. Everything has landed by 1400. */
const at = (ms: number) => ({ "--at": `${Math.round(ms)}ms` }) as CSSProperties;
const HAUL_FROM = 120;
const HAUL_TIME = 560;

/** One picture for each point, so a child can count them. */
function Haul({ game: g, tally }: { game: Game; tally: Tally }) {
  const { gain, bonus, hits } = cupStandings(g);
  const { knockouts, wrecks } = tally;
  const place = g.players[0].place ?? g.players.length;
  const pictures: ReactNode[] = [];
  if (bonus > 0) pictures.push(<Medal place={place} />);
  for (let i = 0; i < Math.min(knockouts, 8); i++)
    pictures.push(<SportsIcon name="ball" />);
  if (knockouts > 8) pictures.push(<b>×{knockouts}</b>);
  for (let i = 0; i < Math.min(wrecks, 8); i++) pictures.push(<CarPicture />);
  if (!pictures.length) return null;
  const gap = Math.min(110, HAUL_TIME / pictures.length);
  return (
    <p
      className="haul"
      role="img"
      aria-label={`Gained ${gain} this round: ${hits} from hits, ${bonus} finish bonus.`}
    >
      {pictures.map((picture, i) => (
        <span
          key={i}
          className={bonus > 0 && i === 0 ? "arrives haul-medal" : "arrives"}
          style={at(HAUL_FROM + i * gap)}
        >
          {picture}
        </span>
      ))}
      <b
        className="arrives gain-pill"
        style={at(HAUL_FROM + pictures.length * gap)}
      >
        +{gain}
      </b>
    </p>
  );
}

/** The top three and the player run toward the flag, one lane each. */
function CupRace({ game }: { game: Game }) {
  const race = cupRace(game);
  const lanes = race.length;
  return (
    <ol className="cup-race" aria-label="Cup race">
      {race.map(({ player: p, place, from, to }, i) => (
        <li
          key={p.id}
          className={p.id === 0 ? "race-you" : ""}
          aria-label={`${placeLabel(place)}: ${p.id === 0 ? "you" : p.name}, ${p.score} points`}
          style={
            {
              "--from": from,
              "--to": to,
              ...at(560 + 70 * (lanes - 1 - i)),
            } as CSSProperties
          }
        >
          <span className="race-lane">
            <span className="race-runner">
              <CompactJersey team={p.team} player={p.id} />
            </span>
          </span>
          <b>{p.score}</b>
        </li>
      ))}
      <li className="race-flag" aria-hidden="true">
        <FinishFlag />
      </li>
    </ol>
  );
}

function HonorPicture({ honor }: { honor: Honor }) {
  if (honor.kind === "cup") return <CupPicture />;
  if (honor.kind === "podium") return <Medal place={honor.place!} />;
  if (honor.kind === "knockouts") return <SportsIcon name="ball" />;
  return <Star />;
}

/** The break after each round, and the celebration after the third city. */
export function Results({
  game: g,
  tally,
  bestBefore,
  onNext,
  onReplay,
  onTeam,
}: {
  game: Game;
  tally: Tally;
  /** The saved best from before this cup. */
  bestBefore: number;
  onNext: () => void;
  /** Same team, same level, at once. */
  onReplay: () => void;
  onTeam: () => void;
}) {
  const me = g.players[0];
  const { rows, place, tied, champions } = cupStandings(g);
  const final = g.round === 3;
  const nextCity = final ? null : cities[g.route[g.round]];
  const won = final ? honors(g, tally, bestBefore) : [];
  const praise = roundPraise(g, tally);
  /** A tap anywhere finishes the arrivals at once. */
  const [still, setStill] = useState(false);
  return (
    <section
      className={`result-overlay ${still ? "is-still" : ""}`}
      aria-live="polite"
      onPointerDown={() => setStill(true)}
    >
      <div className="result-panel">
        <div className="result-summary">
          <h2>
            {final ? (
              <HonorPicture honor={won[0]} />
            ) : (
              praise.place > 3 && <Star />
            )}
            {final ? won[0].text : praise.text}
          </h2>
          {(final ? won.length > 1 : praise.place > 3) && (
            <ul className="honors" aria-label="More to celebrate">
              {final ? (
                won.slice(1).map((honor, i) => (
                  <li key={honor.kind} className="arrives" style={at(60 + i * 90)}>
                    <HonorPicture honor={honor} />
                    {honor.text}
                  </li>
                ))
              ) : (
                <li className="place-pill">{placeLabel(praise.place)} place</li>
              )}
              {!final && praise.beaten > 0 && (
                <li className="arrives" style={at(80)}>
                  <SportsIcon name="ball" />
                  You beat {praise.beaten} {praise.beaten === 1 ? "team" : "teams"}!
                </li>
              )}
            </ul>
          )}
          <Haul game={g} tally={tally} />
          <CupRace game={g} />
          <p className="sr-only">
            {`${me.score} cup ${me.score === 1 ? "point" : "points"}. ${tied ? "Tied " : ""}Rank ${place} of ${g.players.length}.`}
          </p>
          {!me.alive && g.cause && <p className="result-cause">{g.cause}</p>}
          {final && place !== 1 && (
            <p className="cup-winners">
              {champions.length === 1
                ? champions[0].name + " wins the cup"
                : champions.length + " teams share the cup"}
            </p>
          )}
        </div>
        <ol
          className="standings"
          aria-label="Cup standings. Scroll for all teams."
          tabIndex={0}
        >
          {rows.map(({ player: p, place }) => (
            <li
              key={p.id}
              className={p.id === 0 ? "you-row" : ""}
              aria-label={`${p.id === 0 ? "You, " : ""}${p.name}, ${teams[p.team].country}, ${p.score} points`}
            >
              <span>{place}</span>
              <b>
                {teams[p.team].flag} {p.name}
              </b>
              <strong>{p.score}</strong>
            </li>
          ))}
        </ol>
        <div className="result-actions">
          {nextCity ? (
            <button
              className="btn-primary"
              aria-label={`Next round in ${nextCity.name}, ${nextCity.country}`}
              onClick={onNext}
            >
              <span>
                {nextCity.flag} {nextCity.name}
              </span>
              <Icon name="play" />
            </button>
          ) : (
            <>
              <button
                className="btn-primary"
                aria-label="Play again with the same team"
                onClick={onReplay}
              >
                <Icon name="switch" />
                <span>Play again</span>
              </button>
              <button
                className="team-button"
                aria-label="Change team"
                onClick={onTeam}
              >
                <CompactJersey team={me.team} player={0} />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

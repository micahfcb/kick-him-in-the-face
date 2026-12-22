import { cities, teams } from "../cities.ts";
import { goalAt, placementBonus } from "../game.ts";
import { dangerNear } from "../loop/danger.ts";
import type { Match } from "../loop/match.ts";
import { FAST } from "../loop/loop.ts";
import { CompactJersey } from "../Jersey.tsx";
import { Coach } from "./Coach.tsx";
import { Icon } from "./Icon.tsx";
import { KnockoutCard } from "./KnockoutCard.tsx";
import { Pop } from "./Pop.tsx";
import { useHud } from "./useHud.ts";

/** City, score, Pause and the short message in the middle. */
export function Hud({
  match,
  keyboardHints,
  finished,
  onPause,
}: {
  match: Match;
  keyboardHints: boolean;
  finished: boolean;
  onPause: () => void;
}) {
  const g = useHud(match);
  const me = g.players[0];
  const city = cities[g.route[g.round - 1]];
  const safeGoal = goalAt(g, me);
  const aliveCount = g.players.filter((p) => p.alive).length;
  const { message } = match;
  return (
    <header className="hud">
      <div className="city">
        <span className="eyebrow">City {g.round} / 3 · {city.country}</span>
        <strong>
          {city.flag} {city.name}
        </strong>
      </div>
      <button
        className="icon-button pause-button"
        aria-label="Pause game"
        onClick={onPause}
      >
        <Icon name="pause" />
        <span className="pause-label">{keyboardHints ? "Esc" : "Pause"}</span>
      </button>
      <div className="score-strip">
        <span>
          <Pop value={me.score} /> cup points
        </span>
        <span>
          <b>{aliveCount}</b> left
        </span>
      </div>
      <div className="game-message" role="status" hidden={finished}>
        {!me.alive ? (
          <>
            {match.tally.out && match.showCause && (
              <KnockoutCard game={g} out={match.tally.out} />
            )}
            <strong>
              {me.place ? `FINISHED #${me.place}` : "YOU’RE OUT!"}
              {me.place && me.place <= 3
                ? ` · +${placementBonus(me.place)} BONUS`
                : ""}
            </strong>
            <span>{g.cause || "A rival got you."}</span>
            {g.watch !== 0 && message && message !== g.cause && (
              <span className="watch-event">{message}</span>
            )}
          </>
        ) : safeGoal ? (
          <>
            <strong className="safe-message">
              SAFE · {Math.ceil(safeGoal.remaining || 11)}s
            </strong>
            <span>Leave the goal to kick</span>
          </>
        ) : message ? (
          <strong>{message}</strong>
        ) : aliveCount <= 3 ? (
          <strong>FINAL {aliveCount} · Keep going!</strong>
        ) : null}
      </div>
    </header>
  );
}

/** After a knockout: who is on screen, switch player and fast forward. */
export function WatchPanel({ match }: { match: Match }) {
  const g = useHud(match);
  if (g.players[0].alive || g.watch === 0 || g.winner !== null) return null;
  const player = g.players[g.watch];
  const { flag, country } = teams[player.team];
  return (
    <section className="watch-panel" aria-label="Watch remaining players">
      <div>
        <b>Watching {player.name}</b>
        <span>
          {`${flag} ${country}`} · {match.fast ? `${FAST}× speed` : "Normal speed"}
        </span>
      </div>
      <button
        id="watch-next"
        aria-label="Switch player"
        onClick={match.watchNext}
      >
        <span className="watch-jersey">
          <CompactJersey team={player.team} player={player.id} />
          <Icon name="switch" />
        </span>
        <span>Switch</span>
      </button>
      <button
        id="watch-speed"
        aria-label="Fast forward"
        aria-pressed={match.fast}
        onClick={match.toggleFast}
      >
        <Icon name="fast" />
        <span>{match.fast ? `${FAST}×` : "Fast"}</span>
      </button>
      {match.coach.hint === "watch" && <Coach hint="watch" />}
    </section>
  );
}

/** Warnings about lasers and cars near the player. */
export function FieldStatus({ match }: { match: Match }) {
  const g = useHud(match);
  if (!g.players[0].alive || g.winner !== null) return null;
  const danger = dangerNear(g);
  return (
    <aside className="field-status" role="status">
      {danger?.kind === "laser"
        ? "⚠ Laser incoming — move!"
        : danger?.kind === "car"
          ? "⚠ Dodge the car"
          : danger?.kind === "parked"
            ? `Cars start in ${Math.ceil(danger.wait)}s`
            : ""}
    </aside>
  );
}

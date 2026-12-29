import type { Game } from "../game.ts";
import { PowerIcon } from "../PowerIcon.tsx";
import { CompactJersey } from "../Jersey.tsx";
import type { Knockout } from "../loop/tally.ts";
import { CausePicture, Star } from "./pictures.tsx";

const Arrow = () => (
  <svg className="ko-arrow" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9h10V4l9 8-9 8v-5H3Z" fill="currentColor" />
  </svg>
);

/** Who, with what, to me. The sentence below says the same to screen readers. */
export function KnockoutCard({ game, out }: { game: Game; out: Knockout }) {
  const shooter = out.by === null ? undefined : game.players[out.by];
  return (
    <div className="ko-card" aria-hidden="true">
      {shooter && (
        <>
          <CompactJersey team={shooter.team} player={shooter.id} />
          <Arrow />
        </>
      )}
      {out.power ? (
        <span className="cause"><PowerIcon name={out.power} /></span>
      ) : (
        <CausePicture cause={out.cause} />
      )}
      <Arrow />
      <div className="ko-me">
        <CompactJersey team={game.players[0].team} player={0} />
        <Star />
        <Star />
        <Star />
      </div>
    </div>
  );
}

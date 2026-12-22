import { buildId } from "../shell.js";
import { SportsIcon } from "../SportsIcon.tsx";
import { Icon } from "./Icon.tsx";
import { Modal } from "./Modal.tsx";

export function HelpSheet({
  keyboardHints,
  onClose,
}: {
  keyboardHints: boolean;
  onClose: () => void;
}) {
  return (
    <Modal title="How to play" onClose={onClose}>
      <div className="instructions">
        <p>
          <SportsIcon name="move" />
          <span>
            <b>Move</b>Drag to run and turn. Try Tilt or Wheel in Pause.
          </span>
        </p>
        <p>
          <SportsIcon name="ball" />
          <span>
            <b>Kick</b>Face a rival. Tap Kick. Hold Chase to get a ball.
          </span>
        </p>
        <p>
          <SportsIcon name="gift" />
          <span>
            <b>Powers</b>Gifts give 2 energy. Hits give 1 point and 1
            energy. Spend before the next round.
          </span>
        </p>
        <p>
          <SportsIcon name="goal" />
          <span>
            <b>Safe goals</b>Rest for 11 seconds. Leave to kick. Goals
            move!
          </span>
        </p>
        <p>
          <SportsIcon name="warning" />
          <span>
            <b>Watch out</b>Dodge cars, traps, and red plane rings.
          </span>
        </p>
        <p>
          <SportsIcon name="trophy" />
          <span>
            <b>Win the cup</b>Top three earn 3, 2 or 1 extra points.
            Most points after 3 rounds wins.
          </span>
        </p>
      </div>
      {keyboardHints && (
        <p className="small-copy">
          Arrows / WASD: move · Space: kick / chase · E: powers · Esc:
          pause · M: map
        </p>
      )}
      <button className="btn-primary" onClick={onClose}>
        Got it
        <Icon name="play" />
      </button>
      <p className="build-label">Build {buildId()}</p>
    </Modal>
  );
}

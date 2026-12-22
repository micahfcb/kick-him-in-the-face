import { useState } from "react";
import type { Difficulty } from "../game.ts";
import { CompactJersey } from "../Jersey.tsx";
import { buildId } from "../shell.js";
import { Icon } from "./Icon.tsx";
import { Modal } from "./Modal.tsx";
import type { Preferences } from "./preferences.ts";
import { Door } from "./pictures.tsx";
import { SportsIcon } from "../SportsIcon.tsx";
import { voice } from "../voice.ts";
import { SteerSettings } from "./SteerSettings.tsx";
import type { Steering } from "./useSteering.ts";

export function PauseSheet({
  team,
  steering,
  saved,
  difficulty,
  onMute,
  onHelp,
  onLeave,
  onClose,
}: {
  team: number;
  steering: Steering;
  saved: Preferences;
  difficulty: Difficulty;
  onMute: () => void;
  onHelp: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  // Leaving ends the cup, so it takes a second tap in another place.
  if (leaving)
    return (
      <Modal title="Leave the cup?" onClose={onClose}>
        <div className="leave-choice">
          <button className="leave-cup" onClick={onLeave}>
            <Door />
            Leave
          </button>
          <button className="btn-primary" onClick={onClose}>
            <span className="leave-stay" aria-hidden="true">
              <CompactJersey team={team} player={0} />
              <SportsIcon name="ball" />
            </span>
            Keep playing
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal title="Paused" onClose={onClose}>
      <button className="btn-primary" onClick={onClose}>
        Keep playing
        <Icon name="play" />
      </button>
      <SteerSettings steering={steering} />
      <div className="pause-options">
        <button onClick={onMute}>
          <Icon name={saved.muted ? "mute" : "sound"} />
          {saved.muted ? "Sound off" : "Sound on"}
        </button>
        <button onClick={onHelp}>
          <Icon name="help" />
          How to play
        </button>
      </div>
      <button
        className="title-button"
        onClick={() => {
          voice.say("Leave the cup, or keep playing?", "reply");
          setLeaving(true);
        }}
      >
        Back to title
      </button>
      <p className="build-label">
        Difficulty {difficulty[0].toUpperCase() + difficulty.slice(1)} · Best{" "}
        {saved.best} · Build {buildId()}
      </p>
    </Modal>
  );
}

import type { Difficulty } from "../game.ts";
import { buildId } from "../shell.js";
import { Icon } from "./Icon.tsx";
import { Modal } from "./Modal.tsx";
import type { Preferences } from "./preferences.ts";
import { SteerSettings } from "./SteerSettings.tsx";
import type { Steering } from "./useSteering.ts";

export function PauseSheet({
  steering,
  saved,
  difficulty,
  onMute,
  onHelp,
  onLeave,
  onClose,
}: {
  steering: Steering;
  saved: Preferences;
  difficulty: Difficulty;
  onMute: () => void;
  onHelp: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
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
      <button className="title-button" onClick={onLeave}>
        Back to title
      </button>
      <p className="build-label">
        Difficulty {difficulty[0].toUpperCase() + difficulty.slice(1)} · Best{" "}
        {saved.best} · Build {buildId()}
      </p>
    </Modal>
  );
}

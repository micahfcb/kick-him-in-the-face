import { Icon } from "./Icon.tsx";
import type { Preferences } from "./preferences.ts";

/** The title screen. It must stay independent of WebGL and of the match code. */
export function Cover({
  saved,
  keyboardHints,
  returning,
  onPlay,
  onMute,
  onHelp,
}: {
  saved: Preferences;
  keyboardHints: boolean;
  /** The first view must not wait for a transition. */
  returning: boolean;
  onPlay: () => void;
  onMute: () => void;
  onHelp: () => void;
}) {
  return (
    <main className={`cover screen ${returning ? "enters" : ""}`}>
      <img
        className="cover-art"
        src={`${import.meta.env.BASE_URL}cover.webp?v=match4`}
        width="1600"
        height="900"
        alt="Houston number 7 kicks the ball at sunset in a full stadium in Rome. Two rivals look surprised."
      />
      <div className="cover-shade" />
      <h1 className="wordmark" aria-label="Kick Him in the Face!">
        <span>KICK HIM</span>
        <span className="wordmark-link">IN THE</span>
        <span>FACE!</span>
      </h1>
      <div className="cover-bottom">
        <button
          id="start"
          className="btn-primary play-button"
          onClick={onPlay}
        >
          <Icon name="play" />
          PLAY
        </button>
        <div className="cover-tools">
          <button
            className="icon-button"
            aria-label={saved.muted ? "Turn sound on" : "Mute sound"}
            onClick={onMute}
          >
            <Icon name={saved.muted ? "mute" : "sound"} />
          </button>
          <span className="best rotate-tip">
            Turn sideways for a wider view
          </span>
          <span className="best cup-label">
            {saved.best > 0 ? `Best ${saved.best}` : "3 cities · 1 cup"}
          </span>
          <button
            className="icon-button"
            aria-label="How to play"
            onClick={onHelp}
          >
            <Icon name="help" />
          </button>
        </div>
        {keyboardHints && (
          <p className="keyboard-intro">
            Enter to play · WASD / arrows to move
          </p>
        )}
      </div>
    </main>
  );
}

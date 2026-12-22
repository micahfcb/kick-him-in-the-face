import type { Steering } from "./useSteering.ts";

/** Touch, Tilt or Wheel. Shown on the team screen and in the pause dialog. */
export function SteerSettings({ steering }: { steering: Steering }) {
  const { mode, message } = steering;
  return (
    <div className="steer-settings">
      <div className="steer-options" role="group" aria-label="Steering">
        <button
          id="steer-touch"
          aria-pressed={mode === "touch"}
          onClick={() => steering.choose("touch")}
        >
          Touch
        </button>
        <button
          id="steer-tilt"
          aria-pressed={mode === "tilt"}
          disabled={mode === "waiting"}
          onClick={() => steering.choose("tilt")}
        >
          Tilt
        </button>
        <button
          id="steer-wheel"
          aria-pressed={mode === "wheel"}
          onClick={() => steering.choose("wheel")}
        >
          Wheel
        </button>
        {mode === "tilt" && (
          <button id="steer-center" onClick={steering.center}>
            Center
          </button>
        )}
      </div>
      {(message || mode === "tilt" || mode === "wheel") && (
        <p
          className={`steer-hint ${!message ? "tilt-ready-hint" : ""}`}
          role="status"
        >
          {message ||
            (mode === "wheel"
              ? "Hold to go. Turn to steer. Upside down: reverse."
              : "Tilt to turn. Runs for you.")}
        </p>
      )}
    </div>
  );
}

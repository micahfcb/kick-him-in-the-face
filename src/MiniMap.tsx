import { useEffect, useState } from "react";
import { LASER_RADIUS, type Game } from "./game.ts";

import "./minimap.css";

// The top of the map is always forward, even when watching another team.
export function MiniMap({ game }: { game: Game }) {
  const [hidden, setHidden] = useState(false);
  const focus = game.players[game.watch] ?? game.players[0];
  useEffect(() => {
    function toggle(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.key.toLowerCase() !== "m" ||
        document.querySelector("dialog[open]")
      )
        return;
      setHidden((value) => !value);
    }
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, []);
  if (game.winner !== null || !focus.alive) return null;

  const angle = focus.id === 0 ? game.yaw : Math.atan2(focus.dx, -focus.dz);
  const scale = 45 / Math.max(7, game.radius);
  const projection = (x: number, z: number) => {
    const factor = Math.min(scale, 44 / Math.max(0.01, Math.hypot(x, z)));
    return `translate(${x * factor} ${z * factor})`;
  };
  return (
    <button
      className={hidden ? "field-map folded" : "field-map"}
      type="button"
      aria-label={hidden ? "Show field map" : "Hide field map"}
      title={
        hidden
          ? "Show map (M)"
          : "Your arrow faces forward. Dots are rivals. Blue goals are safe. Tap to hide (M)."
      }
      aria-expanded={!hidden}
      onClick={(event) => {
        setHidden(!hidden);
        if (event.detail > 0) event.currentTarget.blur();
      }}
    >
      {hidden ? (
        <svg
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 7 12 3 21 7 29 3V25L21 29 12 25 3 29Z M12 3V25 M21 7V29" />
        </svg>
      ) : (
        <svg viewBox="-55 -55 110 110" aria-hidden="true">
          <circle
            r="52"
            fill="#082447"
            fillOpacity=".86"
            stroke="#fff"
            strokeWidth="2.5"
          />
          <g transform={`rotate(${(-angle * 180) / Math.PI})`}>
            <path
              d="M-45 0H45 M0 -9a9 9 0 1 0 0 18a9 9 0 1 0 0 -18"
              stroke="#ffffff50"
              strokeWidth="1.5"
              fill="none"
            />
            <circle r="45" fill="none" stroke="#6befff" strokeWidth="1.6" />
            {game.cars.map(
              (car, i) =>
                car.warning <= 0 &&
                game.ice <= 0 &&
                Math.hypot(car.x, car.z) < game.radius + 3 && (
                  <path
                    key={i}
                    transform={projection(car.x, car.z)}
                    d="M0 -4 4 0 0 4 -4 0Z"
                    fill="#ff433c"
                    stroke="white"
                    strokeWidth="1.1"
                  />
                ),
            )}
            {game.players.map(
              (p) =>
                p.alive &&
                p.id !== focus.id && (
                  <circle
                    key={p.id}
                    transform={projection(p.x, p.z)}
                    r="3.8"
                    fill={p.color}
                    stroke="white"
                    strokeWidth="1.5"
                  />
                ),
            )}
            {game.goals.map((goal, i) => (
              <g key={i} transform={projection(goal.x, goal.z)}>
                <g transform={`rotate(${(angle * 180) / Math.PI})`}>
                  <rect
                    x="-8"
                    y="-6"
                    width="16"
                    height="12"
                    rx="3"
                    fill="#18def5"
                    stroke="#09244c"
                    strokeWidth="2"
                  />
                  <path
                    d="M-5 3V-3H5V3"
                    fill="none"
                    stroke="#09244c"
                    strokeWidth="2.6"
                  />
                </g>
              </g>
            ))}
            {game.shots
              .filter((s) => s.kind === "laser")
              .map((s, i) => (
                <circle
                  key={i}
                  cx={s.tx * scale}
                  cy={s.tz * scale}
                  r={Math.max(4, Math.min(10, scale * LASER_RADIUS))}
                  stroke="#f8eeff"
                  fill="#bd1680"
                  strokeWidth="1.6"
                />
              ))}
            <g transform={projection(focus.x, focus.z)}>
              <path
                d="M0 -10 7 7 0 4 -7 7Z"
                transform={`rotate(${(angle * 180) / Math.PI})`}
                fill="#ffdc35"
                stroke="#09244c"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <path
                d="M0 -10 7 7 0 4 -7 7Z"
                transform={`rotate(${(angle * 180) / Math.PI})`}
                fill="#ffdc35"
                stroke="white"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </svg>
      )}
    </button>
  );
}
export default MiniMap;

import { useEffect, useState } from "react";
import { cupLeader, LASER_RADIUS } from "./game.ts";
import type { Match } from "./loop/match.ts";
import { useHud } from "./ui/useHud.ts";

import "./minimap.css";

// The top of the map is always forward, even when watching another team.
export function MiniMap({ match }: { match: Match }) {
  const game = useHud(match);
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
  const leaderId = cupLeader(game);
  const leader = leaderId === null ? undefined : game.players[leaderId];
  // Keeps a picture upright while the map turns.
  const upright = `rotate(${(angle * 180) / Math.PI})`;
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
          <defs>
            <linearGradient id="map-rim" x1=".2" y1="0" x2=".7" y2="1">
              <stop offset=".1" stopColor="#fff" />
              <stop offset=".36" stopColor="#c9dbe6" />
              <stop offset=".72" stopColor="#7e9db2" />
              <stop offset="1" stopColor="#dbe8ef" />
            </linearGradient>
            <radialGradient id="map-pitch" cx=".38" cy=".28" r=".85">
              <stop stopColor="#1c5a6b" />
              <stop offset=".55" stopColor="#103a55" />
              <stop offset="1" stopColor="#082440" />
            </radialGradient>
          </defs>
          <circle r="54.5" fill="#071c32" />
          <circle r="50.5" fill="url(#map-pitch)" stroke="url(#map-rim)" strokeWidth="5" />
          <circle r="47.5" fill="none" stroke="#071c32" strokeWidth="1.5" />
          <g transform={`rotate(${(-angle * 180) / Math.PI})`}>
            <path
              d="M-45 0H45 M0 -9a9 9 0 1 0 0 18a9 9 0 1 0 0 -18"
              stroke="#ffffff50"
              strokeWidth="1.5"
              fill="none"
            />
            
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
            {game.crates.map((crate, i) => (
              <g key={i} transform={projection(crate.x, crate.z)}>
                <g transform={upright}>
                  <g className="map-crate">
                    <path d="M-9 -3 0 7 9 -3" fill="none" stroke="#fff" strokeWidth="1.4" />
                    <path d="M-10 -3a10 10 0 0 1 20 0Z" fill="#fff" stroke="#09244c" strokeWidth="1.6" />
                    <path d="M-6.5 -3q0 -7 6.5 -10q6.5 3 6.5 10h-3.5q0 -6 -3 -9q-3 3 -3 9Z" fill="#ff5a36" />
                    <rect x="-3.5" y="4" width="7" height="6" rx="1" fill="#ffdc35" stroke="#09244c" strokeWidth="1.2" />
                  </g>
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
            {leader && (
              <g transform={projection(leader.x, leader.z)}>
                <g transform={upright}>
                  <path
                    transform={leader.id === focus.id ? "translate(0 -9)" : "translate(0 -3)"}
                    d="M-7 -1V-9L-3.5 -5.5 0 -11 3.5 -5.5 7 -9V-1Z"
                    fill="#ffdc35"
                    stroke="#09244c"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            )}
          </g>
          {/* Light on the glass. It stays still while the map turns. */}
          <path
            d="M-43 -14A45 45 0 0 1 -6 -45Q-30 -34 -43 -14Z"
            fill="#fff"
            fillOpacity=".3"
          />
        </svg>
      )}
    </button>
  );
}

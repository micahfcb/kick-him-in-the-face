import type { Obstacle } from "./blocked.ts";
import type { ReactNode } from "react";
import type { Cause } from "../loop/tally.ts";
import { SportsIcon } from "../SportsIcon.tsx";

function Picture({ box = 64, children }: { box?: number; children: ReactNode }) {
  return (
    <svg
      className="picture"
      viewBox={`0 0 ${box} ${box}`}
      fill="none"
      stroke="#09244c"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
const starPath =
  "m32 5 8 17 19 2-14 13 4 19-17-9-17 9 4-19L5 24l19-2Z";

export function Star() {
  return (
    <Picture>
      <path d={starPath} fill="#ffd533" />
      <path d="m32 5 8 17 19 2-14 13 4 19-17-9Z" fill="#f29d12" stroke="none" />
      <path d="m32 13 4 12-4 8-13-5Z" fill="#fff3a6" stroke="none" />
      <path d={starPath} />
    </Picture>
  );
}

const cup =
  "M16 5h32v15c0 12-6 19-16 19S16 32 16 20ZM28 38h8v9h-8ZM17 47h30v12H17Z";

/** The gold cup, like the one on the podium. */
export function CupPicture() {
  return (
    <Picture>
      <path
        d="M17 11H6v5c0 9 5 14 14 15M47 11h11v5c0 9-5 14-14 15"
        stroke="#09244c"
        strokeWidth="10"
      />
      <path
        d="M17 11H6v5c0 9 5 14 14 15M47 11h11v5c0 9-5 14-14 15"
        stroke="#f2a516"
        strokeWidth="5"
      />
      <path d={cup} fill="#ffd533" />
      <path d="M38 5h10v15c0 11-5 18-13 19 5-8 4-20 3-34Z" fill="#f29d12" stroke="none" />
      <path d="M21 9h5v14l-3 6q-2-5-2-10Z" fill="#fff3a6" stroke="none" />
      <path d="M17 51h30v8H17Z" fill="#1f66bd" />
      <path d={cup} />
      <path d="m32 11 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1Z" fill="#fff" strokeWidth="1.6" />
    </Picture>
  );
}

/** Flames for the level: one is easy, three are hard. */
export function Flame() {
  return (
    <svg viewBox="0 0 32 40" className="flame" aria-hidden="true">
      <path
        d="M17 2c2 8 12 13 12 24 0 8-6 13-13 13S3 34 3 26c0-6 4-9 5-14 3 2 4 4 4 7 4-4 6-10 5-17Z"
        fill="#ff7a2e"
        stroke="#071c32"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M17 16c1 5 6 7 6 13 0 5-3 8-7 8s-7-3-7-7c0-3 2-5 3-7 2 1 2 2 3 3 2-3 3-6 2-10Z" fill="#ffd533" />
    </svg>
  );
}

/** A sports car, like the red ones on the pitch. */
export function CarPicture() {
  return (
    <Picture>
      <path d="M4 42V32l12-4 8-11h17l9 11 10 4v10Z" fill="#f04f3f" />
      <path d="M5 37h54v5H5Z" fill="#b52a35" stroke="none" />
      <path d="M8 32.5l10-3h32" stroke="#ff9a86" />
      <path d="M4 42V32l12-4 8-11h17l9 11 10 4v10Z" />
      <path d="m21 28 6-7h5v7Zm15 0v-7h4l6 7Z" fill="#c6f6ff" />
      <circle cx="17" cy="43" r="7" fill="#24465a" />
      <circle cx="47" cy="43" r="7" fill="#24465a" />
      <circle cx="17" cy="43" r="2" fill="#fff" />
      <circle cx="47" cy="43" r="2" fill="#fff" />
    </Picture>
  );
}

const causes: Record<Cause, ReactNode> = {
  ball: <SportsIcon name="ball" />,
  car: <CarPicture />,
  // The same red plate with pale spikes that lies on the grass.
  trap: (
    <Picture>
      <path d="M5 40 17 28h30l12 12-9 14H14Z" fill="#ef5043" />
      <path
        d="m14 38 5-24 6 24Zm12 0 6-28 6 28Zm13 0 6-24 5 24Z"
        fill="#f3e9c5"
      />
    </Picture>
  ),
  plane: (
    <Picture>
      <path d="m28 28-13 32h34L36 28Z" fill="#f05582" stroke="none" />
      <path
        d="M4 20c0-5 5-7 12-7h26l12-9v13c4 1 6 2 6 5 0 4-6 6-12 6H16C9 28 4 26 4 20Z"
        fill="#f1f7fb"
      />
      <path d="M22 21h18L28 34h-8Z" fill="#72b8f0" />
      <path d="M11 17h5" />
    </Picture>
  ),
};
export function CausePicture({ cause }: { cause: Cause }) {
  return <span className="cause">{causes[cause]}</span>;
}

/** Light, middle and shade of each metal. */
const metal = {
  1: ["#fff3a6", "#ffd533", "#f29d12"],
  2: ["#ffffff", "#dbe6ee", "#9db4c6"],
  3: ["#ffd3a3", "#e8995a", "#b0602b"],
} as const;

/** The podium bonus: the medal's color and its number give the place. */
export function Medal({ place }: { place: number }) {
  const [light, base, shade] = metal[place as keyof typeof metal] ?? metal[2];
  return (
    <Picture>
      <path d="M16 3h14l7 21h-9Z" fill="#459ff0" />
      <path d="M48 3H34l-7 21h9Z" fill="#1f66bd" />
      <circle cx="32" cy="41" r="21" fill={base} />
      <path d="M46 26a21 21 0 0 1-29 29 25 25 0 0 0 29-29Z" fill={shade} stroke="none" />
      <path d="M16 38a17 17 0 0 1 11-13" stroke={light} strokeWidth="4" />
      <circle cx="32" cy="41" r="21" />
      <text
        x="32"
        y="50"
        textAnchor="middle"
        fontFamily="system-ui, sans-serif"
        fontSize="26"
        fontWeight="800"
        fill="#09244c"
        stroke="none"
      >
        {place}
      </text>
    </Picture>
  );
}

export function FinishFlag() {
  return (
    <Picture>
      <path d="M12 62V4h42v32H12" fill="#fff" stroke="#fff" strokeWidth="5" />
      <path
        d="M12 6h10v9H12Zm20 0h10v9H32ZM22 15h10v10H22Zm20 0h10v10H42ZM12 25h10v9H12Zm20 0h10v9H32Z"
        fill="#09244c"
        stroke="none"
      />
    </Picture>
  );
}

/** A round sign over a power that cannot work now, although it is paid for. */
export function ObstacleSign({ picture, missing }: Obstacle) {
  return (
    <span className={`obstacle ${missing ? "is-missing" : ""}`} aria-hidden="true">
      {picture === "ball" || picture === "goal" || picture === "move" ? (
        <SportsIcon name={picture} />
      ) : (
        <svg
          viewBox="0 0 48 48"
          fill="none"
          stroke="#071c32"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {picture === "rival" ? (
            <>
              <path d="M8 46c0-13 6-19 16-19s16 6 16 19Z" fill="#3f8df0" />
              <circle cx="24" cy="15" r="11" fill="#f0b184" />
              <path d="M13 14C13 0 35 0 35 14c-6 0-9-2-11-5-2 3-6 5-11 5Z" fill="#5b3320" />
            </>
          ) : picture === "trap" ? (
            <>
              <path d="m24 4 5 8 9-3-1 9 8 6-8 5 1 10-9-3-5 8-5-8-9 3 1-10-8-5 8-6-1-9 9 3Z" fill="#f04f3f" />
              <circle cx="24" cy="24" r="7" fill="#fff" />
            </>
          ) : (
            <>
              <circle cx="24" cy="24" r="20" fill="#fff" />
              <path d="M24 12v12l8 6" strokeWidth="5" />
            </>
          )}
        </svg>
      )}
      {missing && (
        <svg className="obstacle-slash" viewBox="0 0 48 48">
          <path d="M8 40 40 8" stroke="#fff" strokeWidth="9" />
          <path d="M8 40 40 8" stroke="#e5342b" strokeWidth="5.5" />
        </svg>
      )}
    </span>
  );
}

/** Out through the door: the cup ends. */
export const Door = () => (
  <svg
    className="picture"
    viewBox="0 0 48 48"
    fill="none"
    stroke="#071c32"
    strokeWidth="3"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 4h24v40H6Z" fill="#c98a4b" />
    <path d="M6 4 21 10v38L6 44Z" fill="#f0b56b" />
    <circle cx="17" cy="28" r="1.8" fill="#071c32" stroke="none" />
    <path d="M25 19h9v-7l12 12-12 12v-7h-9Z" fill="#f04f3f" />
  </svg>
);

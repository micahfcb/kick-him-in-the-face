import type { ReactNode } from "react";

/** Original, shape-distinct power badges. */
export function PowerIcon({ name }: { name: string }) {
  const drawings: Record<string, ReactNode> = {
    grow: (
      <>
        <path d="M24 55V34H14L32 7l18 27H40v21Z" fill="#ffdb34" />
        <path d="M6 17V7h10m32 0h10v10" stroke="#72b8f0" strokeWidth="4" />
      </>
    ),
    shrink: (
      <>
        <path d="M25 12v19H15l17 24 17-24H39V12Z" fill="#a5f3d9" />
        <path d="M7 45v12h11m28 0h11V45" stroke="#72b8f0" strokeWidth="4" />
      </>
    ),
    laser: (
      <>
        <path d="m7 49 11-24 8 4 4 14-9 12Z" fill="#ffaf71" />
        <path d="M29 35 57 9M32 41 60 15" stroke="#f05582" strokeWidth="5" />
        <path d="m48 6 2 7 8 2m-6 10 7 1" stroke="#ffdb34" strokeWidth="3" />
      </>
    ),
    mini: (
      <>
        <path d="m9 52 19-16-7-9L5 42Z" fill="#ffaf71" />
        <path d="m24 30 18-10m-15 15 19-1m-22-9 8-15" stroke="#72b8f0" />
        <circle cx="35" cy="8" r="5" fill="#ffdb34" />
        <circle cx="48" cy="17" r="5" fill="#ffdb34" />
        <circle cx="54" cy="31" r="5" fill="#ffdb34" />
        <circle cx="48" cy="45" r="5" fill="#ffdb34" />
        <circle cx="36" cy="55" r="5" fill="#ffdb34" />
      </>
    ),
    speed: (
      <>
        <path
          d="m15 20 16 12-16 12M31 20l16 12-16 12"
          stroke="#ffaf71"
          strokeWidth="7"
        />
        <path d="M9 13h14M6 51h17" stroke="#72b8f0" />
      </>
    ),
    shield: (
      <>
        <path
          d="m32 9 20 8v15c0 12-20 23-20 23S12 44 12 32V17Z"
          fill="#72b8f0"
        />
        <path d="m22 31 7 7 14-15" stroke="white" strokeWidth="5" />
      </>
    ),
    triple: (
      <>
        <path d="m32 49-19-27m19 27V16m0 33 19-27" stroke="#72b8f0" />
        <circle cx="12" cy="18" r="8" fill="#ffaf71" />
        <circle cx="32" cy="12" r="8" fill="#ffdb34" />
        <circle cx="52" cy="18" r="8" fill="#ffaf71" />
      </>
    ),
    thunder: (
      <>
        <path d="M8 20h16M5 32h16M8 44h16" stroke="#ffaf71" />
        <circle cx="40" cy="32" r="19" fill="#ffdb34" />
        <path d="m40 20 10 8-4 12H34l-4-12Z" fill="white" />
      </>
    ),
    lightning: (
      <>
        <path d="m36 6-23 30h17l-3 22 24-32H34Z" fill="#ffdb34" />
        <path d="m8 12 5 5m40 30 5 5M7 48l6-5m39-27 6-5" stroke="#c5adff" />
      </>
    ),
    boomerang: (
      <>
        <path d="M13 22a22 22 0 1 1 1 26" stroke="#ffdb34" strokeWidth="8" />
        <path d="m4 8 1 23 23-3Z" fill="#ffaf71" />
        <circle cx="34" cy="34" r="11" fill="white" />
        <path d="m34 27 7 5-3 8h-8l-3-8Z" fill="#102b40" />
      </>
    ),
    recall: (
      <>
        <path
          d="M15 28a19 19 0 1 1 6 23M15 12v16H3"
          stroke="#72b8f0"
          strokeWidth="5"
        />
        <circle cx="35" cy="33" r="11" fill="#ffaf71" />
        <path d="m35 26 6 5-2 7h-8l-2-7Z" fill="white" />
      </>
    ),
    magnet: (
      <>
        <path
          d="M14 11v25a18 18 0 0 0 36 0V11H38v25a6 6 0 0 1-12 0V11Z"
          fill="#f05582"
        />
        <path d="M14 22h12m12 0h12" stroke="white" strokeWidth="6" />
        <path d="m5 33-3-5m57 5 3-5M32 7v8" stroke="#ffb700" />
      </>
    ),
    ice: (
      <>
        <path
          d="M32 5v54M9 18l46 28M9 46l46-28M25 10l7 7 7-7m-14 44 7-7 7 7M9 26l10-2-2-10m30 36-2-10 10-2M9 38l10 2-2 10m30-36-2 10 10 2"
          stroke="#79d9ef"
          strokeWidth="4"
        />
        <circle cx="32" cy="32" r="6" fill="white" />
      </>
    ),
    pulse: (
      <>
        <circle cx="32" cy="32" r="23" fill="#e0d6ff" stroke="#c5adff" />
        <circle cx="32" cy="32" r="14" fill="#c5adff" />
        <path d="m7 33 13-1 6-12 9 24 6-12h16" stroke="white" strokeWidth="4" />
      </>
    ),
    clear: (
      <>
        <path d="m18 45 23-28 8 7-23 28Z" fill="#12b8bf" />
        <path
          d="m17 43-9 8 18 6 4-8M13 15l3 6m36 17 6 2M29 6v7"
          stroke="#ff9d29"
          strokeWidth="5"
        />
      </>
    ),
    armor: (
      <>
        <path
          d="M32 6 55 16v17c0 15-23 25-23 25S9 48 9 33V16Z"
          fill="#b7a2ff"
        />
        <path
          d="M32 15 46 22v12c0 7-14 15-14 15S18 41 18 34V22Z"
          stroke="#d9faff"
          strokeWidth="4"
        />
        <path d="m32 23-7 12h7v9l9-15h-9Z" fill="white" />
      </>
    ),
    warp: (
      <>
        <ellipse
          cx="33"
          cy="33"
          rx="19"
          ry="26"
          stroke="#b7a2ff"
          strokeWidth="6"
        />
        <ellipse cx="33" cy="33" rx="10" ry="18" fill="#c6f6ff" />
        <path d="M4 32h30m-8-9 10 9-10 9" stroke="#ff9d29" strokeWidth="5" />
      </>
    ),
    refill: (
      <>
        <path d="M9 29h47v27H9Z" fill="#ff9d29" />
        <path d="M6 21h52v12H6Z" fill="#ffd84b" />
        <path d="M32 21v35" stroke="white" strokeWidth="6" />
        <path
          d="M32 21C9 20 14 1 25 10Zm0 0C54 20 50 1 39 10Z"
          fill="#f35c83"
        />
        <path d="m5 11 3 3m49-2 3-3" stroke="#b7a2ff" strokeWidth="4" />
      </>
    ),
    slow: (
      <>
        <circle
          cx="32"
          cy="34"
          r="23"
          fill="#d8f4ff"
          stroke="#72b8f0"
          strokeWidth="4"
        />
        <path
          d="M32 21v14l10 6M26 5h12M32 5v6"
          stroke="#72b8f0"
          strokeWidth="5"
        />
        <path d="M3 28h13M1 39h12M6 50h11" stroke="#ff9d29" strokeWidth="4" />
      </>
    ),
    ghost: (
      <>
        <path d="M13 54V29a19 19 0 0 1 38 0v25l-10-6-9 7-9-7Z" fill="#a5f3d9" />
        <ellipse cx="25" cy="29" rx="3" ry="5" fill="#09244c" />
        <ellipse cx="40" cy="29" rx="3" ry="5" fill="#09244c" />
        <path d="m28 40 4 3 4-3" />
      </>
    ),
  };
  return (
    <svg
      className="power-icon"
      viewBox="0 0 64 64"
      fill="none"
      stroke="#09244c"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {drawings[name] ?? drawings.lightning}
    </svg>
  );
}

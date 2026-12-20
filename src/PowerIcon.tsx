import type { ReactNode } from "react";

/** Original, shape-distinct power badges. */
export function PowerIcon({ name }: { name: string }) {
  const drawings: Record<string, ReactNode> = {
    speed: (
      <>
        <path
          d="m15 20 16 12-16 12M31 20l16 12-16 12"
          stroke="#ff681f"
          strokeWidth="7"
        />
        <path d="M9 13h14M6 51h17" stroke="#0877eb" />
      </>
    ),
    shield: (
      <>
        <path
          d="m32 9 20 8v15c0 12-20 23-20 23S12 44 12 32V17Z"
          fill="#0877eb"
        />
        <path d="m22 31 7 7 14-15" stroke="white" strokeWidth="5" />
      </>
    ),
    triple: (
      <>
        <path d="m32 49-19-27m19 27V16m0 33 19-27" stroke="#0877eb" />
        <circle cx="12" cy="18" r="8" fill="#ff681f" />
        <circle cx="32" cy="12" r="8" fill="#ffdb34" />
        <circle cx="52" cy="18" r="8" fill="#ff681f" />
      </>
    ),
    thunder: (
      <>
        <path d="M8 20h16M5 32h16M8 44h16" stroke="#ff681f" />
        <circle cx="40" cy="32" r="19" fill="#ffdb34" />
        <path d="m40 20 10 8-4 12H34l-4-12Z" fill="white" />
      </>
    ),
    lightning: (
      <>
        <path d="m36 6-23 30h17l-3 22 24-32H34Z" fill="#ffdb34" />
        <path d="m8 12 5 5m40 30 5 5M7 48l6-5m39-27 6-5" stroke="#a05aff" />
      </>
    ),
    recall: (
      <>
        <path
          d="M15 28a19 19 0 1 1 6 23M15 12v16H3"
          stroke="#0877eb"
          strokeWidth="5"
        />
        <circle cx="35" cy="33" r="11" fill="#ff681f" />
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
          stroke="#10bce7"
          strokeWidth="4"
        />
        <circle cx="32" cy="32" r="6" fill="white" />
      </>
    ),
    pulse: (
      <>
        <circle cx="32" cy="32" r="23" fill="#e0d6ff" stroke="#a05aff" />
        <circle cx="32" cy="32" r="14" fill="#a05aff" />
        <path d="m7 33 13-1 6-12 9 24 6-12h16" stroke="white" strokeWidth="4" />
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

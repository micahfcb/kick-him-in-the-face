import { useId, type ReactNode } from "react";

type SportIconName = "move" | "ball" | "gift" | "goal" | "warning" | "trophy";

/** One consistent 48-unit drawing grid for help and result artwork. */
export function SportsIcon({ name }: { name: SportIconName }) {
  const ballId = useId();
  const art: Record<SportIconName, ReactNode> = {
    move: (
      <>
        <path
          d="m24 2 9 10h-5v8h8v-5l10 9-10 9v-5h-8v8h5l-9 10-9-10h5v-8h-8v5L2 24l10-9v5h8v-8h-5Z"
          fill="#ffd533"
        />
      </>
    ),
    ball: (
      <>
        <defs>
          <radialGradient id={`${ballId}-shade`} cx="32%" cy="24%" r="78%">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".65" stopColor="#f1f5f5" />
            <stop offset="1" stopColor="#a7bac6" />
          </radialGradient>
          <clipPath id={`${ballId}-edge`}>
            <circle cx="24" cy="24" r="21" />
          </clipPath>
        </defs>
        <circle cx="24" cy="24" r="22" fill="#fff" stroke="#fff" strokeWidth="3" />
        <circle cx="24" cy="24" r="21" fill={`url(#${ballId}-shade)`} stroke="#152b3b" strokeWidth="1.8" />
        <g clipPath={`url(#${ballId}-edge)`} stroke="#263e4c" strokeWidth="1.2" strokeLinejoin="round">
          <path d="m24 15 9 6.5L29.5 32h-11L15 21.5Z" fill="#152b3b" />
          <path d="m18 3 12 0-1 6-5 3-5-3ZM2 15l7-1 3 5-2 6-8 2Zm7 21 6-1 4 5-1 7-9-4Zm21 4 4-5 6 1 2 7-11 4Zm8-21 3-5 7 1v12l-10-2Z" fill="#152b3b" />
          <path d="m24 12 0 3m-5-6-7 10m-2 6 5 10m4 5h11m4-5 4-10m0-6L29 9M15 21.5 12 19m6.5 13L15 35m14.5-3 4.5 3m-1-13.5 5-2.5" fill="none" />
        </g>
        <path d="M11 14a17 17 0 0 1 9-7" stroke="#fff" strokeWidth="2" opacity=".7" />
      </>
    ),
    gift: (
      <>
        <path d="M8 23h32v20H8Z" fill="#ff9d45" />
        <path d="M5 15h38v8H5Z" fill="#ffd533" />
        <path d="M21 15h6v28h-6Z" fill="#fff" />
        <path fill="#f4497f" d="M24 15C5 15 10 1 18 6l6 9Zm0 0C43 15 38 1 30 6l-6 9Z" />
      </>
    ),
    goal: (
      <>
        <path d="M5 13l8-7h30v28l-8 7H5Z" fill="#0c858f" />
        <path d="M5 41V13h30v28M35 13l8-7v28M5 13l8-7h30" stroke="#fff" strokeWidth="3.5" />
        <path
          d="M13 13v28m7-28v28m7-28v28M5 22h30M5 31h30m0-9 8-7m-8 16 8-7"
          strokeWidth="1.5"
          stroke="#fff"
        />
      </>
    ),
    warning: (
      <>
        <path d="m24 5 20 36H4Z" fill="#f04f3f" />
        <path d="M24 17v11" stroke="#fff" strokeWidth="4.5" />
        <circle cx="24" cy="35" r="2.6" fill="#fff" stroke="none" />
      </>
    ),
    trophy: (
      <>
        <path
          d="M14 11H6v5c0 7 5 10 11 10m17-15h8v5c0 7-5 10-11 10"
          stroke="#f2a516"
          strokeWidth="5"
        />
        <path d="M14 6h20v13c0 9-6 13-10 13s-10-4-10-13ZM21 32h6v9h-6Z" fill="#ffd533" />
        <path d="M14 6h20v13c0 9-6 13-10 13s-10-4-10-13Z" />
        <path d="M15 41h18v5H15Z" fill="#459ff0" />
        <path
          d="m24 11 2 5 5 .5-4 3.5 1 5-4-2.5-4 2.5 1-5-4-3.5 5-.5Z"
          fill="#fff"
          stroke="none"
        />
      </>
    ),
  };
  return (
    <svg
      className="ball-icon"
      viewBox="0 0 48 48"
      fill="none"
      stroke="#071c32"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {art[name]}
    </svg>
  );
}

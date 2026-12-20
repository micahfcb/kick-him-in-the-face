import type { ReactNode } from "react";

type SportIconName = "move" | "ball" | "gift" | "goal" | "warning" | "trophy";

/** One consistent 48-unit drawing grid for help and result artwork. */
export function SportsIcon({ name }: { name: SportIconName }) {
  const colors: Record<SportIconName, string> = {
    move: "#f1f7fb",
    ball: "#f1f7fb",
    gift: "#ffda59",
    goal: "#76dbd5",
    warning: "#ffae86",
    trophy: "#ffda59",
  };
  const art: Record<SportIconName, ReactNode> = {
    move: (
      <>
        <path d="M24 5v38M5 24h38M17 12l7-7 7 7M17 36l7 7 7-7M12 17l-7 7 7 7m24-14 7 7-7 7" />
      </>
    ),
    ball: (
      <>
        <circle cx="24" cy="24" r="19" />
        <path
          d="m24 14 10 7-4 12H18l-4-12Z"
          fill="currentColor"
          stroke="none"
        />
        <path d="M24 5v9M6 18l8 3m-3 17 7-5m12 0 7 5m-3-17 8-3" />
      </>
    ),
    gift: (
      <>
        <path d="M8 23h32v20H8ZM5 15h38v8H5ZM24 15v28" />
        <path d="M24 15C5 15 10 1 18 6l6 9Zm0 0C43 15 38 1 30 6l-6 9Z" />
      </>
    ),
    goal: (
      <>
        <path d="M5 41V13h30v28M5 13l8-7h30v28l-8 7M35 13l8-7" />
        <path
          d="M13 13v28m7-28v28m7-28v28M5 22h30M5 31h30m0-9 8-7m-8 16 8-7"
          strokeWidth="1.5"
          opacity=".65"
        />
      </>
    ),
    warning: (
      <>
        <path d="m24 5 20 36H4Z" />
        <path d="M24 17v11" strokeWidth="4" />
        <circle cx="24" cy="34" r="2" fill="currentColor" stroke="none" />
      </>
    ),
    trophy: (
      <>
        <path d="M14 6h20v13c0 9-6 13-10 13s-10-4-10-13ZM14 11H6v5c0 7 5 10 11 10m17-15h8v5c0 7-5 10-11 10M24 32v9m-10 2h20M18 41h12" />
        <path
          d="m24 11 2 5 5 .5-4 3.5 1 5-4-2.5-4 2.5 1-5-4-3.5 5-.5Z"
          fill="currentColor"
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
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ color: colors[name] }}
      aria-hidden="true"
      focusable="false"
    >
      {art[name]}
    </svg>
  );
}

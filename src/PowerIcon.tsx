import { useId } from "react";
import type { ReactNode } from "react";

/** Light, middle and shade of one color. The hard steps match the 3D art. */
const tones = {
  gold: ["#fff3a6", "#ffd533", "#f29d12"],
  orange: ["#ffd3a3", "#ff9d45", "#e2661c"],
  pink: ["#ff9fbd", "#f4497f", "#bd2160"],
  red: ["#ff9a86", "#f04f3f", "#b52a35"],
  blue: ["#b4e2ff", "#459ff0", "#1f66bd"],
  cyan: ["#e4fdff", "#79dff5", "#2ba7d1"],
  teal: ["#93f3e4", "#1fc2bd", "#0c858f"],
  mint: ["#dcffef", "#8cf0cb", "#3fbf98"],
  purple: ["#dccfff", "#a182f7", "#6a48c9"],
  white: ["#ffffff", "#f3f8fb", "#b9cfdd"],
} as const;
type Tone = keyof typeof tones;

const football = (x: number, y: number, r: number, fill: string) => (
  <g key={`${x}-${y}`}>
    <circle cx={x} cy={y} r={r} fill={fill} />
    <path
      d="m0-4.6 4.4 3.2-1.7 5.2h-5.4l-1.7-5.2Z"
      transform={`translate(${x} ${y}) scale(${r / 11})`}
      fill="#09244c"
      stroke="none"
    />
  </g>
);

/** A bare hand that reaches in from the lower left. */
const palm = (fill: string) => (
  <path
    d="M5 59 3 45q0-6 5-9l9-10q4-3 6 0l1 5 7-2q5 0 5 4 3 1 2 5 2 2 0 5 1 3-2 5l-9 6q-5 3-10 4l-4 2Z"
    fill={fill}
  />
);

const drawings: Record<string, (c: (tone: Tone) => string) => ReactNode> = {
  // A big arrow up with a big child in it, and corners that push outward.
  grow: (c) => (
    <>
      <path d="M5 19V6h13M46 6h13v13" className="wide" stroke={c("blue")} />
      <path d="M32 4 57 32H45v28H19V32H7Z" fill={c("gold")} />
      <circle cx="32" cy="25" r="6" fill={c("white")} />
      <path d="M22 37q10-7 20 0l-2 9h-3v9H27v-9h-3Z" fill={c("white")} />
    </>
  ),
  shrink: (c) => (
    <>
      <path d="M5 46v13h13M46 59h13V46" className="wide" stroke={c("blue")} />
      <path d="M32 60 9 34h12V5h22v29h12Z" fill={c("mint")} />
      <circle cx="32" cy="34" r="3.8" fill={c("white")} />
      <path d="M26.5 41q5.5-4 11 0l-1.5 5h-1v5h-6v-5h-1Z" fill={c("white")} />
    </>
  ),
  laser: (c) => (
    <>
      <path d="m27 31 30-22" className="beam" stroke={c("pink")} />
      <path d="m27 31 30-22" className="core" stroke="#fff" />
      <path d="m30 45 28-10" className="beam" stroke={c("pink")} />
      <path d="m30 45 28-10" className="core" stroke="#fff" />
      <path d="m52 3 2.5 6 6 1-4.5 4 1 6-5-3-6 2 2-6-4-4 6-.5Z" fill={c("gold")} />
      {palm(c("orange"))}
      <path d="m24 31-6 6" />
    </>
  ),
  mini: (c) => (
    <>
      <path
        d="M26 27v-9m8 11 6-7m-2 15 9-3m-10 9 7 3"
        className="wide"
        stroke={c("blue")}
      />
      {(
        [
          [27, 8],
          [46, 13],
          [56, 31],
          [52, 50],
        ] as const
      ).map(([x, y]) => football(x, y, 9, c("gold")))}
      {palm(c("orange"))}
      <path d="m24 31-6 6" />
    </>
  ),
  speed: (c) => (
    <>
      <path d="M3 15h16M1 32h12M3 49h16" className="wide" stroke={c("blue")} />
      <path d="M13 8h15l17 24-17 24H13l15-24Z" fill={c("gold")} />
      <path d="M30 8h15l17 24-17 24H30l15-24Z" fill={c("orange")} />
    </>
  ),
  shield: (c) => (
    <>
      <path
        d="M32 4q10 7 23 7v19c0 16-10 25-23 31C19 55 9 46 9 30V11q13 0 23-7Z"
        fill={c("white")}
      />
      <path
        d="M32 11q8 5 17 6v13c0 12-7 18-17 24-10-6-17-12-17-24V17q9-1 17-6Z"
        fill={c("blue")}
      />
      <path d="m22 32 8 8 14-17" className="wide" stroke="#fff" />
    </>
  ),
  triple: (c) => (
    <>
      <path
        d="M32 59 15 26m17 33V26m0 33 17-33"
        className="wide"
        stroke={c("blue")}
      />
      {football(12, 21, 10.5, c("orange"))}
      {football(52, 21, 10.5, c("orange"))}
      {football(32, 15, 12, c("gold"))}
    </>
  ),
  thunder: (c) => (
    <>
      <path
        d="M36 9 11 13l6 6L1 24l10 7-8 9 13 1-5 10 27 4Z"
        fill={c("orange")}
      />
      {football(40, 32, 22, c("gold"))}
    </>
  ),
  lightning: (c) => (
    <>
      <path
        d="m9 12 7 6m39 27 6 6M5 48l8-5m39-26 8-5"
        className="wide"
        stroke={c("purple")}
      />
      <path d="M41 2 12 36h15l-6 26 31-37H35Z" fill={c("gold")} />
    </>
  ),
  boomerang: (c) => (
    <>
      <path
        d="M14 47A24 24 0 1 0 15 17"
        className="beam"
        stroke={c("gold")}
      />
      <path d="M3 3v26l25-4Z" fill={c("orange")} />
      {football(33, 33, 12, c("white"))}
    </>
  ),
  recall: (c) => (
    <>
      <path
        d="M47 13A23 23 0 1 0 55 36"
        className="beam"
        stroke={c("blue")}
      />
      <path d="m40 1 21 13-22 11Z" fill={c("blue")} />
      {football(32, 34, 13, c("orange"))}
    </>
  ),
  magnet: (c) => (
    <>
      <path d="m3 10 6 7m52-7-6 7M32 3v11" className="wide" stroke={c("gold")} />
      <path
        d="M9 20h16v17a7 7 0 0 0 14 0V20h16v18a23 23 0 0 1-46 0Z"
        fill={c("pink")}
      />
      <path d="M9 20h16v10H9Zm30 0h16v10H39Z" fill={c("white")} />
    </>
  ),
  ice: (c) => (
    <>
      <path
        d="M32 5v54M9 18.5l46 27M9 45.5l46-27M24 8l8 8 8-8M24 56l8-8 8 8M7 28l11-3-3-11m42 14-11-3 3-11M7 36l11 3-3 11m42-14-11 3 3 11"
        className="wide"
        stroke={c("cyan")}
      />
      <path d="m32 22 9 5v10l-9 5-9-5V27Z" fill={c("white")} />
    </>
  ),
  pulse: (c) => (
    <>
      <circle cx="32" cy="32" r="29" fill={c("purple")} />
      <circle cx="32" cy="32" r="20" fill="#e6dcff" />
      <circle cx="32" cy="32" r="12" fill={c("purple")} />
      <path
        d="m32 12 5 12 13-3-7 11 8 10-13-1-6 12-5-12-13 2 8-11-8-11 13 3Z"
        fill={c("gold")}
      />
    </>
  ),
  clear: (c) => (
    <>
      <path d="m58 5-24 28" className="wide" stroke={c("orange")} />
      <path d="m26 24 16 14-6 9-19-17Z" fill={c("orange")} />
      <path d="M17 30 36 47q-6 12-20 13Q5 60 3 50q9-6 14-20Z" fill={c("teal")} />
      <path d="M22 38q-3 9-10 14m17-8q-4 9-10 13" />
      <path d="m48 45 6 3m-3 7 8 2m-2-20 5-2" className="wide" stroke={c("gold")} />
    </>
  ),
  armor: (c) => (
    <>
      <path d="M32 2 58 17v30L32 62 6 47V17Z" fill={c("purple")} />
      <path d="M32 11 50 21.5v21L32 53 14 42.5v-21Z" fill="#d9faff" />
      <path d="M36 14 20 35h10l-3 16 17-22H34Z" fill={c("gold")} />
    </>
  ),
  warp: (c) => (
    <>
      <ellipse cx="40" cy="32" rx="21" ry="29" fill={c("purple")} />
      <ellipse cx="41" cy="32" rx="13" ry="21" fill={c("cyan")} />
      <path d="M3 25h21V14l20 18-20 18V39H3Z" fill={c("orange")} />
    </>
  ),
  refill: (c) => (
    <>
      <path d="m3 9 6 5m52-5-6 5M32 1v4" className="wide" stroke={c("purple")} />
      <path d="M9 31h46v29H9Z" fill={c("orange")} />
      <path d="M5 21h54v13H5Z" fill={c("gold")} />
      <path d="M27 21h10v39H27Z" fill={c("white")} />
      <path
        d="M32 21C8 23 11 1 24 7q6 3 8 14Zm0 0C56 23 53 1 40 7q-6 3-8 14Z"
        fill={c("pink")}
      />
    </>
  ),
  slow: (c) => (
    <>
      <path d="M26 4h12v8H26Z" fill={c("orange")} />
      <circle cx="32" cy="36" r="24" fill={c("blue")} />
      <circle cx="32" cy="36" r="17" fill={c("white")} />
      <path d="M32 24v13l9 5" className="hand" />
      <path d="m49 11 6 6" className="wide" stroke={c("orange")} />
    </>
  ),
  ghost: (c) => (
    <>
      <path
        d="M10 58V28a22 22 0 0 1 44 0v30l-8-6-7 7-7-6-7 6-7-7Z"
        fill={c("mint")}
      />
      <ellipse cx="24" cy="28" rx="4" ry="6" fill="#09244c" />
      <ellipse cx="40" cy="28" rx="4" ry="6" fill="#09244c" />
      <path d="M26 40q6 6 12 0" />
      <path d="m22.5 26 0-1m16 1 0-1" stroke="#fff" />
    </>
  ),
};

/** Sticker pictures: a white edge, a navy line and one main color each. */
export function PowerIcon({ name }: { name: string }) {
  const id = useId().replace(/:/g, "");
  const used = new Set<Tone>();
  const art = (drawings[name] ?? drawings.lightning)((tone) => {
    used.add(tone);
    return `url(#${id}${tone})`;
  });
  return (
    <svg
      className="power-icon"
      viewBox="-5 -5 74 74"
      fill="none"
      stroke="#09244c"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <defs>
        {[...used].map((tone) => {
          const [light, base, shade] = tones[tone];
          return (
            // User space, because a straight line has no box to fill.
            <linearGradient
              key={tone}
              id={id + tone}
              gradientUnits="userSpaceOnUse"
              x1="16"
              y1="2"
              x2="46"
              y2="62"
            >
              <stop offset=".26" stopColor={light} />
              <stop offset=".3" stopColor={base} />
              <stop offset=".66" stopColor={base} />
              <stop offset=".7" stopColor={shade} />
            </linearGradient>
          );
        })}
      </defs>
      <g className="sticker-edge">{art}</g>
      <g className="sticker-line">{art}</g>
      <g className="sticker-art">{art}</g>
    </svg>
  );
}

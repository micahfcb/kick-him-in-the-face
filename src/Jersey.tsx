import { useId } from "react";
import { teams } from "./cities.ts";
import { kitInk, kitNumber } from "./ui/kitColors.ts";

// Original apparel illustration, sharing its colors, gussets and woven chevron
// with kitPrint. The back faces the viewer, just as it does during play.
export function Jersey({ team }: { team: number }) {
  const t = teams[team] ?? teams[0];
  const ink = kitInk(t.color);
  const id = useId().replace(/:/g, "");
  const shape =
    "M77 26 Q90 23 94 24 Q110 36 126 24 Q130 23 143 26 L164 34 Q175 38 183 49 L205 79 Q198 92 180 99 L163 79 Q158 108 160 135 L166 194 Q111 209 54 194 L60 135 Q62 108 57 79 L40 99 Q22 92 15 79 L37 49 Q45 38 56 34Z";
  return (
    <svg
      className="atlas-jersey"
      viewBox="8 14 204 200"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={`${id}-cut`}>
          <path d={shape} />
        </clipPath>
        <linearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2=".7">
          <stop offset=".2" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".22" stopColor="#fff" stopOpacity=".1" />
          <stop offset=".62" stopColor="#fff" stopOpacity="0" />
          <stop offset=".64" stopColor="#0b1d55" stopOpacity=".24" />
          <stop offset="1" stopColor="#0b1d55" stopOpacity=".34" />
        </linearGradient>
        <pattern
          id={`${id}-weave`}
          width="48"
          height="19"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="m-24 0 24 9 24-9 24 9 24-9"
            fill="none"
            stroke="#091f37"
            strokeOpacity=".055"
            strokeWidth="5"
          />
          <path
            d="m-24 3 24 9 24-9 24 9 24-9"
            fill="none"
            stroke="#fff"
            strokeOpacity=".07"
          />
        </pattern>
      </defs>
      <path
        d={shape}
        fill={t.color}
        stroke="#071c32"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <g clipPath={`url(#${id}-cut)`}>
        <path d={shape} fill={`url(#${id}-weave)`} />
        <path
          d="M56 68 Q72 112 64 164 L61 201 M164 68 Q148 112 156 164 L159 201"
          fill="none"
          stroke={t.accent}
          strokeWidth="9"
        />
        <path
          d="M62 83 Q72 118 68 152 M158 83 Q148 118 152 152"
          fill="none"
          stroke={ink}
          strokeOpacity=".55"
          strokeWidth="1"
        />
        <path
          d="m75 28-22 12Q46 43 39 54 M145 28l22 12q7 3 14 14"
          fill="none"
          stroke={t.accent}
          strokeWidth="4"
        />
        <path
          d="M54 47 Q62 58 57 79 M166 47 Q158 58 163 79"
          fill="none"
          stroke="#091f37"
          strokeOpacity=".24"
          strokeWidth="1.3"
        />
        <path
          d="m13 78 29 20 5-7-29-21M207 78l-29 20-5-7 29-21"
          fill={t.accent}
        />
        <path
          d="m18 78 24 16M202 78l-24 16"
          stroke={ink}
          strokeWidth="1.4"
          opacity=".8"
        />
        <path
          d="M53 189 Q110 203 167 189 L167 199 Q110 214 53 199Z"
          fill={t.accent}
        />
        <path
          d="M55 189 Q110 203 165 189"
          stroke={ink}
          strokeWidth="1"
          opacity=".7"
          fill="none"
        />
        <path
          d="M62 90q7 22 13 27l-8-24 M158 90q-7 22-13 27l8-24 M65 166l13 18-10-27 M153 158l-9 27 13-18"
          fill="#0b1d55"
          opacity=".3"
        />
        {/* Big painted folds, and light along the left edge. */}
        <path
          d="M160 128q-20 34-52 44 30 2 58-12Z M58 112q14 22 34 28-20 4-31-4Z"
          fill="#0b1d55"
          opacity=".17"
        />
        <path
          d="M57 79 40 99M60 135q-2 30-5 56M56 34 37 49 15 79"
          stroke="#fff"
          strokeOpacity=".5"
          strokeWidth="5"
          fill="none"
        />
        <path
          d="M73 133q-1 25 4 31 M146 121q-4 23-2 34 M83 184q21 8 48 2"
          fill="none"
          stroke="#fff"
          strokeOpacity=".13"
          strokeWidth="2"
        />
        <path d={shape} fill={`url(#${id}-light)`} />
      </g>
      <path d="M91 25q19 12 38 0l-3 12q-16 12-32 0Z" fill="#071c32" />
      <path
        d="M91 25q19 22 38 0"
        fill="none"
        stroke={t.accent}
        strokeWidth="7"
      />
      <path
        d="M92 26q18 19 36 0"
        fill="none"
        stroke={ink}
        strokeOpacity=".6"
        strokeWidth="1"
      />
      <text
        x="110"
        y="70"
        textAnchor="middle"
        fill={ink}
        fontFamily="Arial, sans-serif"
        fontWeight="900"
        fontSize={t.name.length > 10 ? "10" : "12"}
        textLength={t.name.length > 9 ? "87" : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {t.name.toUpperCase()}
      </text>
      <path
        d="M87 84h48v14l-28 71H88l30-69H87Z"
        fill={ink}
        stroke={t.color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M91 89h37"
        fill="none"
        stroke={t.color}
        strokeOpacity=".55"
        strokeWidth="1"
      />
    </svg>
  );
}

/** Simplified at 48px: same sleeves, fitted body and trim as the lineup shirt. */
export function CompactJersey({
  team,
  player,
}: {
  team: number;
  player: number;
}) {
  const t = teams[team] ?? teams[0];
  return (
    <svg
      className="shirt shirt-small"
      viewBox="0 0 80 80"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M28 9 16 14 5 29q4 6 11 8l7-8 1 18-2 23q18 6 36 0l-2-23 1-18 7 8q7-2 11-8L64 14 52 9q-12 9-24 0Z"
        fill={t.color}
        stroke="#071c32"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path
        d="M52 9 64 14l11 15q-4 6-11 8l-7-8-1 18 2 23q-9 3-18 3 11-12 9-42 0-13 3-22Z"
        fill="#0b1d55"
        opacity=".24"
      />
      <path
        d="M27 13 18 17 9 28"
        fill="none"
        stroke="#fff"
        strokeOpacity=".65"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="m8 28 9 6m46 0 9-6M28 10q12 12 24 0M24 67q16 5 32 0"
        fill="none"
        stroke={t.accent}
        strokeWidth="4"
      />
      <path
        d="m23 29 3 15-1 20m32-35-3 15 1 20"
        fill="none"
        stroke={t.accent}
        strokeWidth="2"
      />
      <text
        x="40"
        y="55"
        textAnchor="middle"
        fontFamily="Arial,sans-serif"
        fontSize="32"
        fontWeight="900"
        fill={kitInk(t.color)}
      >
        {kitNumber(player)}
      </text>
    </svg>
  );
}

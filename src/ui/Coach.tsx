import type { Hint } from "../loop/coach.ts";

const spoken: Record<Hint, string> = {
  move: "Drag the pad up to run.",
  kick: "Tap Kick to shoot.",
  chase: "Hold Chase to get a ball.",
  retap: "Lift your thumb, then tap Kick.",
  power: "Tap the lightning button to pick a power.",
  watch: "Tap the arrows to go fast.",
};

/** A hand that shows the next action on its control. It never takes a touch. */
export function Coach({ hint, wheel }: { hint: Hint; wheel?: boolean }) {
  const hold = hint === "move" && wheel;
  return (
    <div className={`coach coach-${hint} ${hint === "power" || hint === "watch" ? "from-side" : hint === "move" ? "" : "from-above"} ${hold ? "coach-wheel" : ""}`}>
      <span className="sr-only" role="status">
        {hold ? "Hold the wheel to run. Turn it to steer." : spoken[hint]}
      </span>
      {hint === "move" && !hold ? (
        <svg className="coach-track" viewBox="0 0 24 60" aria-hidden="true">
          <path d="M12 56V8M3 18 12 6l9 12" />
        </svg>
      ) : (
        <span className="coach-ring" />
      )}
      {hint === "retap" && (
        <svg className="coach-lift" viewBox="0 0 20 26" aria-hidden="true">
          <path d="M10 23V4M4 10l6-6 6 6" />
        </svg>
      )}
      <svg className="coach-hand" viewBox="0 0 64 72" aria-hidden="true">
        {/* The fingertip is at 22,4. */}
        <path
          d="M22 4c4 0 6 3 6 6v20l3-1c3-1 5 0 6 3 3-2 6-1 7 2 4-1 7 1 7 5v12c0 11-7 18-18 18-9 0-13-4-17-11L6 43c-2-4 2-8 6-5l4 4V10c0-3 2-6 6-6Z"
          fill="#fff"
          stroke="#09244c"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M31 30v9m7-7v8m7-5v6"
          fill="none"
          stroke="#09244c"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

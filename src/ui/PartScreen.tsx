import { useEffect, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { SportsIcon } from "../SportsIcon.tsx";
import { Recovery } from "./Recovery.tsx";
import type { Part } from "./parts.ts";
import "./loading.css";

/** Follows a part and starts it. `value` is undefined until it has arrived. */
export function usePart<T>(part: Part<T>) {
  const state = useSyncExternalStore(part.subscribe, part.state);
  useEffect(() => void part.load(), [part]);
  return { ...state, value: part.value() };
}

/** The ball rolls along the pitch toward the goal as the parts arrive. */
export function LoadingPitch({ done, steps }: { done: number; steps: number }) {
  return (
    <div
      className="loading-pitch"
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={steps}
      aria-valuenow={done}
      style={{ "--loaded": done / steps } as React.CSSProperties}
    >
      <span className="loading-ball">
        <SportsIcon name="ball" />
      </span>
      <span className="loading-goal">
        <SportsIcon name="goal" />
      </span>
    </div>
  );
}

/** Shows `children(value)` when the part is here, and a picture of progress before. */
export function PartScreen<T>({
  part,
  children,
}: {
  part: Part<T>;
  children: (value: T) => ReactNode;
}) {
  const { value, done, steps, failed } = usePart(part);
  if (value) return children(value);
  return (
    <main className="loading-screen screen">
      <LoadingPitch done={done} steps={steps} />
      {failed && (
        <Recovery
          message="The next part did not arrive. Check the internet and try again."
          onRetry={() => void part.retry()}
        />
      )}
    </main>
  );
}

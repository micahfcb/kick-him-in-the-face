import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { inverseTurn, presentationTurn } from "./orientation.ts";
import { wheelArc, wheelInput } from "./wheel.ts";

export function SteeringWheel({
  onChange,
}: {
  onChange: (x: number, z: number, held: boolean) => void;
}) {
  const pointer = useRef<number | null>(null);
  const last = useRef<number | null>(null);
  const rotation = useRef(0);
  const [angle, setAngle] = useState(0);
  const [held, setHeld] = useState(false);
  const pointAngle = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const p = inverseTurn(
      event.clientX - rect.left - rect.width / 2,
      event.clientY - rect.top - rect.height / 2,
      presentationTurn(),
    );
    return Math.hypot(p.x, p.y) < 8 ? null : Math.atan2(p.y, p.x);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    last.current = null;
    rotation.current = 0;
    setAngle(0);
    setHeld(false);
    onChange(0, 0, false);
  };
  return (
    <div
      className={`steering-wheel ${held ? "is-held" : ""}`}
      role="group"
      aria-label="Steering wheel. Hold to run straight. Rotate to turn. Turn upside down to reverse. Release to stop."
      onPointerDown={(event) => {
        if (event.button !== 0 || pointer.current !== null) return;
        event.preventDefault();
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        last.current = pointAngle(event);
        rotation.current = 0;
        setAngle(0);
        setHeld(true);
        onChange(0, -1, true);
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== pointer.current) return;
        const next = pointAngle(event);
        if (next === null) return;
        if (last.current !== null)
          rotation.current += wheelArc(last.current, next);
        last.current = next;
        setAngle(rotation.current);
        const input = wheelInput(rotation.current);
        onChange(input.x, input.z, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <svg
        viewBox="0 0 120 120"
        aria-hidden="true"
        style={{ transform: `rotate(${angle}rad)` }}
      >
        <circle
          cx="60"
          cy="60"
          r="48"
          fill="#0a2032cc"
          stroke="#071c32"
          strokeWidth="16"
        />
        <circle
          cx="60"
          cy="60"
          r="48"
          fill="none"
          stroke="#c9dbe6"
          strokeWidth="11"
        />
        <path
          d="m17 48 29 11m57-11L74 59M60 75v31"
          stroke="#c9dbe6"
          strokeWidth="7"
        />
        <circle
          cx="60"
          cy="60"
          r="17"
          fill="#286180"
          stroke="#071c32"
          strokeWidth="3"
        />
        <path
          d="m54 60 6-7 6 7m-6-7v15"
          fill="none"
          stroke="#f5c94a"
          strokeWidth="3.5"
        />
        <path
          d="M20 40A45 45 0 0 1 48 17"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M51 12h18" stroke="#f5a81f" strokeWidth="11" />
      </svg>
      <span className="wheel-state">
        {!held ? "HOLD" : Math.cos(angle) < -0.25 ? "REVERSE" : "GO"}
      </span>
    </div>
  );
}

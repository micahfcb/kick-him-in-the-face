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
        if (pointer.current !== null) return;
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
          fill="#102334"
          stroke="#d9e6ed"
          strokeWidth="12"
        />
        <circle
          cx="60"
          cy="60"
          r="47"
          fill="none"
          stroke="#657b8c"
          strokeWidth="3"
        />
        <path
          d="M16 48 51 58M104 48 69 58M60 72v34"
          stroke="#d5e4ed"
          strokeWidth="13"
        />
        <circle
          cx="60"
          cy="62"
          r="20"
          fill="#1b344a"
          stroke="#a4b9c6"
          strokeWidth="3"
        />
        <path d="m60 49-9 15h7v9l11-16h-8Z" fill="#ffd84b" />
        <path d="M53 12h14" stroke="#ffd84b" strokeWidth="8" />
      </svg>
      <span className="wheel-state">
        {!held ? "HOLD" : Math.cos(angle) < -0.25 ? "REVERSE" : "GO"}
      </span>
    </div>
  );
}

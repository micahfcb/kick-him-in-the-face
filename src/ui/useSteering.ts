import { useEffect, useMemo, useRef, useState } from "react";
import { createSteering } from "../steering.ts";
import type { SteerMode } from "../steering.ts";

export type ControlMode = SteerMode | "wheel";
export type Steering = {
  mode: ControlMode;
  message: string;
  choose: (mode: "touch" | "tilt" | "wheel") => void;
  center: () => void;
  /** The tilt turn right now, from -1 to 1. The match loop reads it each frame. */
  read: () => number;
};

/** The steering choice lasts across screens and rounds, but is never saved. */
export function useSteering(): Steering {
  const [mode, setMode] = useState<ControlMode>("touch");
  const [message, setMessage] = useState("");
  const sensor = useRef<ReturnType<typeof createSteering> | null>(null);
  useEffect(() => {
    setMode("touch");
    setMessage("");
    sensor.current = createSteering((next, text) => {
      setMode(next);
      setMessage(text);
    });
    return () => sensor.current?.dispose();
  }, []);
  return useMemo(
    () => ({
      mode,
      message,
      choose(next) {
        // Ask for motion access inside the tap, before any asynchronous work.
        if (next === "tilt") return void sensor.current?.enable();
        sensor.current?.disable();
        if (next === "wheel") {
          setMode("wheel");
          setMessage("");
        }
      },
      center: () => sensor.current?.center(),
      read: () => sensor.current?.read() ?? 0,
    }),
    [mode, message],
  );
}

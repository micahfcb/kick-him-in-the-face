import { useEffect } from "react";

/** Keeps the tablet's screen on while `active`. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let cancelled = false,
      lock: WakeLockSentinel | undefined;
    void navigator.wakeLock
      ?.request("screen")
      .then((value) => {
        if (cancelled) void value.release();
        else lock = value;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void lock?.release();
    };
  }, [active]);
}

import { useRef } from "react";

/** A number that jumps once each time it goes up. */
export function Pop({ value }: { value: number }) {
  const last = useRef(value);
  const rises = useRef(0);
  if (value > last.current) rises.current++;
  last.current = value;
  // A new key is a new element, which starts the animation again.
  return (
    <b key={rises.current} className={rises.current ? "pop" : undefined}>
      {value}
    </b>
  );
}

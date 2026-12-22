import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { keyboardInput } from "../buttonInput.ts";
import { Icon } from "./Icon.tsx";

export function Modal({
  children,
  title,
  onClose,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const el = ref.current!;
    (keyboardInput()
      ? el.querySelector<HTMLElement>(".sheet-heading button")
      : el
    )?.focus({ preventScroll: true });
    el.scrollTop = 0;
  }, [title]);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="sheet-title"
    >
      <div className="sheet-heading">
        <h2 id="sheet-title">{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

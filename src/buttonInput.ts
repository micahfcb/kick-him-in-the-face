/** Button feedback follows an input's lifetime, never the browser's sticky :active. */
export function installButtonInput() {
  const root = document.documentElement;
  root.dataset.input = "pointer";
  const pointers = new Map<
    number,
    { button: HTMLButtonElement; x: number; y: number }
  >();
  const keyboard = new Map<string, HTMLButtonElement>();
  const buttonAt = (target: EventTarget | null) => {
    const button = target instanceof Element ? target.closest("button") : null;
    return button &&
      !button.disabled &&
      button.getAttribute("aria-disabled") !== "true"
      ? button
      : null;
  };
  const release = (button: HTMLButtonElement) => {
    if (
      ![...pointers.values()].some((p) => p.button === button) &&
      ![...keyboard.values()].includes(button)
    )
      delete button.dataset.pressed;
  };
  const end = (event: PointerEvent) => {
    const press = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (press) release(press.button);
  };
  const down = (event: PointerEvent) => {
    root.dataset.input = "pointer";
    if (event.button !== 0) return;
    const button = buttonAt(event.target);
    if (!button) return;
    pointers.set(event.pointerId, {
      button,
      x: event.clientX,
      y: event.clientY,
    });
    button.dataset.pressed = "true";
  };
  const move = (event: PointerEvent) => {
    const press = pointers.get(event.pointerId);
    if (
      press &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12
    )
      end(event);
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    root.dataset.input = "keyboard";
    if (event.repeat || !["Enter", " "].includes(event.key)) return;
    const button = buttonAt(event.target);
    if (button) {
      keyboard.set(event.key, button);
      button.dataset.pressed = "true";
    }
  };
  const keyup = (event: KeyboardEvent) => {
    const button = keyboard.get(event.key);
    keyboard.delete(event.key);
    if (button) release(button);
  };
  const clear = () => {
    const buttons = [...pointers.values()]
      .map((p) => p.button)
      .concat([...keyboard.values()]);
    pointers.clear();
    keyboard.clear();
    buttons.forEach(release);
  };
  const focusout = (event: FocusEvent) => {
    for (const [key, button] of keyboard) {
      if (button !== event.target) continue;
      keyboard.delete(key);
      release(button);
    }
  };
  const events = {
    pointerdown: down,
    pointermove: move,
    pointerup: end,
    pointercancel: end,
    lostpointercapture: end,
    keydown,
    keyup,
    visibilitychange: clear,
    focusout,
  };
  for (const [name, listener] of Object.entries(events))
    document.addEventListener(name, listener as EventListener, {
      capture: true,
    });
  window.addEventListener("blur", clear);
  window.addEventListener("gameorientationchange", clear);
  return () => {
    clear();
    for (const [name, listener] of Object.entries(events))
      document.removeEventListener(name, listener as EventListener, {
        capture: true,
      });
    window.removeEventListener("blur", clear);
    window.removeEventListener("gameorientationchange", clear);
  };
}

export function keyboardInput() {
  return document.documentElement.dataset.input === "keyboard";
}

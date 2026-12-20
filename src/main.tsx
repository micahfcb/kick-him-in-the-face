import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { askToKeepStorage } from "./shell.js";
import "./styles.css";
import { createOrientation } from "./orientation.ts";

// Keep long presses and drags inside the game. Leave touchstart and
// pointer events alone so wheel steering, scrolling and taps still work.
const gestures = new AbortController();
for (const type of ["selectstart", "dragstart", "contextmenu"]) {
  document.addEventListener(type, (event) => event.preventDefault(), {
    capture: true,
    signal: gestures.signal,
  });
}
if (import.meta.hot) import.meta.hot.dispose(() => gestures.abort());

const orientation = createOrientation();
if (import.meta.hot) import.meta.hot.dispose(() => orientation.dispose());

askToKeepStorage();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

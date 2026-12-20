import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { askToKeepStorage } from "./shell.js";
import "./styles.css";
import { createOrientation } from "./orientation.ts";

const orientation = createOrientation();
if (import.meta.hot) import.meta.hot.dispose(() => orientation.dispose());

askToKeepStorage();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

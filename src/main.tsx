import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "mafs/core.css";
import "./theme/theme.css";
import "./theme/designs/shared.css";
import "./theme/designs/moonrise.css";
import "./theme/designs/observatory.css";
import "./theme/designs/hills.css";
import "./theme/designs/puzzle.css";
import "./theme/designs/sketchbook.css";
import { App } from "./app/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

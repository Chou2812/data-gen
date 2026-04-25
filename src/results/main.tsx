import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Results } from "./Results";
import "../popup/globals.css";

const container = document.getElementById("root");
if (!container) throw new Error("Root container missing");

createRoot(container).render(
  <StrictMode>
    <Results />
  </StrictMode>,
);

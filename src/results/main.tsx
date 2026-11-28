import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Results } from "./Results";
import "../popup/globals.css";

const container = document.getElementById("root");
if (!container) throw new Error("Root container missing");

createRoot(container).render(
  <StrictMode>
    <Results />
    <footer className="mt-8 border-t border-border pt-4 text-center text-[11px] text-muted-foreground">
      Made by{" "}
      <span className="font-semibold text-foreground">Minh Chau Pham</span>
    </footer>
  </StrictMode>,
);

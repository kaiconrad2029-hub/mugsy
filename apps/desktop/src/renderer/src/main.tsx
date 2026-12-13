import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { installMockApiIfNeeded } from "./lib/mockApi";
import "./index.css";

// When the UI is opened in a plain browser (e.g. `vite` for design work),
// install a fake bridge so every screen still renders.
installMockApiIfNeeded();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

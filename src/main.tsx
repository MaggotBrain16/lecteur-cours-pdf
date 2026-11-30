import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router";
// Polices embarquées dans l'app (aucun téléchargement : 100 % hors ligne).
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource-variable/bricolage-grotesque";
import "./app/theme.css";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {/* HashRouter : les adresses sont du type #/cours/3, sans risque au rechargement de la fenêtre. */}
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);

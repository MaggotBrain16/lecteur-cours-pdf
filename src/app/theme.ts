// Thème clair / sombre / système, mémorisé dans la table `parametre`.
import { useCallback, useEffect, useState } from "react";
import { ecrireParametre, lireParametre } from "../db/parametres";

export type Theme = "clair" | "sombre" | "systeme";

// Requête média du thème Windows : vraie si l'utilisateur est en mode sombre.
const SOMBRE_SYSTEME = window.matchMedia("(prefers-color-scheme: dark)");

/** Pose `data-theme` sur <html> : le CSS (theme.css) fait le reste. */
function appliquer(theme: Theme) {
  const sombre = theme === "sombre" || (theme === "systeme" && SOMBRE_SYSTEME.matches);
  document.documentElement.dataset.theme = sombre ? "sombre" : "clair";
}

/** Thème courant + fonction pour le changer. À n'utiliser qu'une fois, en haut de l'app. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>("systeme");

  // Au démarrage : relire le choix enregistré.
  useEffect(() => {
    lireParametre("theme").then((t) => t && setTheme(t as Theme));
  }, []);

  // À chaque changement : appliquer, et suivre Windows si on est en mode « système ».
  useEffect(() => {
    appliquer(theme);
    const suivre = () => appliquer(theme);
    SOMBRE_SYSTEME.addEventListener("change", suivre);
    return () => SOMBRE_SYSTEME.removeEventListener("change", suivre);
  }, [theme]);

  const changer = useCallback((t: Theme) => {
    setTheme(t);
    void ecrireParametre("theme", t);
  }, []);

  return [theme, changer];
}

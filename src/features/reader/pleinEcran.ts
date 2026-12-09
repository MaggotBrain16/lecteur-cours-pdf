// Mode lecture plein écran : la fenêtre passe en plein écran, l'en-tête disparaît
// et la barre d'outils s'efface tant que la souris ne bouge pas.
// F11 ou le bouton de la barre l'active ; F11 ou Échap le quitte ; quitter le lecteur le quitte aussi.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Délai d'inactivité de la souris avant d'effacer la barre d'outils. */
const DELAI_BARRE_MS = 2500;

export function usePleinEcran() {
  const [actif, setActif] = useState(false);
  const [barreVisible, setBarreVisible] = useState(true);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const actifRef = useRef(actif);
  actifRef.current = actif;

  const definir = useCallback((valeur: boolean) => {
    setActif(valeur);
    setBarreVisible(true);
    void getCurrentWindow().setFullscreen(valeur).catch(() => {});
  }, []);
  const basculer = useCallback(() => definir(!actifRef.current), [definir]);

  // F11 bascule ; Échap quitte (en phase de capture, avant les raccourcis du lecteur, et seulement si actif).
  useEffect(() => {
    function touche(e: KeyboardEvent) {
      if (e.key === "F11") {
        e.preventDefault();
        basculer();
      } else if (e.key === "Escape" && actif && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.stopPropagation();
        definir(false);
      }
    }
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  }, [actif, basculer, definir]);

  // Barre d'outils : visible au moindre mouvement, effacée après un moment sans bouger.
  useEffect(() => {
    if (!actif) return;
    function bouger() {
      setBarreVisible(true);
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => setBarreVisible(false), DELAI_BARRE_MS);
    }
    bouger();
    window.addEventListener("mousemove", bouger);
    return () => {
      window.removeEventListener("mousemove", bouger);
      clearTimeout(minuterie.current);
    };
  }, [actif]);

  // En quittant le lecteur (retour, autre écran), la fenêtre reprend sa taille.
  useEffect(() => () => void getCurrentWindow().setFullscreen(false).catch(() => {}), []);

  return { actif, barreVisible, basculer };
}

export type PleinEcran = ReturnType<typeof usePleinEcran>;

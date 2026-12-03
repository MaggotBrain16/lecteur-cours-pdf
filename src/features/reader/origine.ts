// Page d'où l'on a ouvert le lecteur (Accueil, « À revoir », Favoris, un cours…) : le bouton retour y ramène.
// Elle voyage dans l'état de navigation (location.state) et se transmet d'un chapitre à l'autre
// (précédent / suivant, recherche), pour que le retour mène toujours à la liste de départ.
import { useLocation } from "react-router";

export interface EtatLecteur {
  origine: string;
}

/** État à passer en ouvrant un chapitre : la page courante, ou l'origine déjà connue si l'on est dans le lecteur. */
export function useEtatVersLecteur(): EtatLecteur | undefined {
  const { pathname, state } = useLocation();
  if (pathname.startsWith("/chapitre/")) return lireOrigine(state) ? (state as EtatLecteur) : undefined;
  return { origine: pathname };
}

/** Origine mémorisée pour le chapitre affiché, ou null (ouverture directe). */
export function useOrigine(): string | null {
  return lireOrigine(useLocation().state);
}

function lireOrigine(state: unknown): string | null {
  const origine = (state as Partial<EtatLecteur> | null)?.origine;
  return typeof origine === "string" && origine.startsWith("/") ? origine : null;
}

/** Libellé du bouton retour selon la page d'origine. */
export function libelleOrigine(origine: string): string | null {
  if (origine === "/") return "l'accueil";
  if (origine === "/liste/a-revoir") return "« À revoir »";
  if (origine === "/liste/favoris") return "Favoris";
  if (origine === "/reglages") return "Réglages";
  return null;
}

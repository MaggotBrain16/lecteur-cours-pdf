// Barre de recherche dans le chapitre (Ctrl+F). Elle n'affiche que l'état ;
// la recherche elle-même est faite par le PDFFindController du lecteur.
import type { RefObject } from "react";
import { Icone } from "../../shared/ui";
import styles from "./Lecteur.module.css";

interface Props {
  champ: RefObject<HTMLInputElement | null>;
  terme: string;
  resultats: { current: number; total: number };
  onChange: (terme: string) => void;
  onSuivant: () => void;
  onPrecedent: () => void;
  onFermer: () => void;
}

export function BarreRecherche({ champ, terme, resultats, onChange, onSuivant, onPrecedent, onFermer }: Props) {
  return (
    <form
      role="search"
      aria-label="Rechercher dans le chapitre"
      className={styles.recherche}
      onSubmit={(e) => {
        e.preventDefault(); // Entrée : résultat suivant (sans recharger la page)
        onSuivant();
      }}
    >
      <Icone nom="loupe" />
      <label htmlFor="terme" className="sr-only">
        Rechercher dans le chapitre
      </label>
      <input
        id="terme"
        ref={champ}
        autoFocus
        value={terme}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Maj + Entrée : résultat précédent.
          if (e.key === "Enter" && e.shiftKey) {
            e.preventDefault();
            onPrecedent();
          }
        }}
      />
      {/* aria-live : le lecteur d'écran annonce le nombre de résultats quand il change. */}
      <span className="gris" aria-live="polite">
        {terme ? (resultats.total ? `${resultats.current} sur ${resultats.total}` : "Aucun résultat") : ""}
      </span>
      <button type="button" className="btn btn-icone btn-fantome" aria-label="Résultat précédent" onClick={onPrecedent}>
        <Icone nom="chevronHaut" />
      </button>
      <button type="submit" className="btn btn-icone btn-fantome" aria-label="Résultat suivant">
        <Icone nom="chevronBas" />
      </button>
      <button type="button" className="btn btn-icone btn-fantome" aria-label="Fermer la recherche" onClick={onFermer}>
        <Icone nom="croix" />
      </button>
    </form>
  );
}

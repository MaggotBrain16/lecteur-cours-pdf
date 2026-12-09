// Petits composants d'affichage réutilisés sur tous les écrans.
import { useState, type ReactNode } from "react";
import { LIBELLES_STATUT, type Statut } from "../features/library/arbre";

// Tracés des icônes (style « trait », 24×24). Ajouter une icône = ajouter une entrée ici.
const TRACES = {
  accueil: <path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  etoile: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" />,
  revoir: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  reglages: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  chevronBas: <path d="m6 9 6 6 6-6" />,
  chevronDroite: <path d="m9 6 6 6-6 6" />,
  chevronGauche: <path d="m15 6-6 6 6 6" />,
  chevronHaut: <path d="m6 15 6-6 6 6" />,
  alerte: <path d="M12 3 2 20h20zM12 10v4M12 17v.01" />,
  panneau: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
    </>
  ),
  loupe: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  importer: <path d="M12 15V3M7 8l5-5 5 5M5 21h14" />,
  dossier: <path d="M3 6h6l2 2h10v11H3z" />,
  note: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5" />,
  coche: <path d="m5 12 5 5 9-10" />,
  croix: <path d="M6 6l12 12M18 6 6 18" />,
  moins: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  largeur: <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />,
  pleinEcran: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  quitterPleinEcran: <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />,
  deuxPages: (
    <>
      <rect x="2.5" y="4" width="8.5" height="16" rx="1.5" />
      <rect x="13" y="4" width="8.5" height="16" rx="1.5" />
    </>
  ),
  fichier: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5" />
    </>
  ),
  poignee: (
    <g fill="currentColor" stroke="none">
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </g>
  ),
};

export type NomIcone = keyof typeof TRACES;

/** Icône décorative (masquée aux lecteurs d'écran : le bouton qui la contient porte le texte). */
export function Icone({ nom, taille = 18, plein = false }: { nom: NomIcone; taille?: number; plein?: boolean }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill={plein ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {TRACES[nom]}
    </svg>
  );
}

/** Barre de progression accessible (role="progressbar"). */
export function Piste({ pourcentage, libelle, hauteur }: { pourcentage: number; libelle: string; hauteur?: number }) {
  return (
    <div
      className="piste"
      style={hauteur ? { height: hauteur } : undefined}
      role="progressbar"
      aria-valuenow={pourcentage}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={libelle}
    >
      <span style={{ width: `${pourcentage}%` }} />
    </div>
  );
}

/** Pastille « Lu / À revoir / Non lu ». */
export function ChipStatut({ statut }: { statut: Statut }) {
  return <span className={`chip chip-${statut}`}>{LIBELLES_STATUT[statut]}</span>;
}

/** Texte posé sur un coup de surligneur de la couleur donnée. */
export function Surligne({ couleur, children }: { couleur: string; children: ReactNode }) {
  return (
    <span className="mk" style={{ background: couleur }}>
      {children}
    </span>
  );
}

/**
 * Miniature de PDF : l'image de la page 1 si elle existe (`src`),
 * sinon une page stylisée (un titre et quelques lignes) en attendant l'indexation.
 */
export function Miniature({ largeur, src }: { largeur: number; src?: string | null }) {
  const [erreur, setErreur] = useState(false); // image absente ou illisible → page stylisée
  const hauteur = Math.round(largeur * 1.35);
  const style = {
    width: largeur,
    height: hauteur,
    flex: "none",
    background: "var(--feuille)",
    borderRadius: 4,
    boxShadow: "0 0 0 1px rgba(27,42,74,.10), 0 4px 10px -4px rgba(27,42,74,.25)",
  } as const;
  if (src && !erreur) {
    return <img src={src} alt="" loading="lazy" onError={() => setErreur(true)} style={{ ...style, objectFit: "cover", objectPosition: "top" }} />;
  }
  const ligne = (w: string, h = 3, couleur = "#c9d0dd") => (
    <i style={{ display: "block", width: w, height: h, borderRadius: 2, background: couleur }} />
  );
  return (
    // Marges en pixels, proportionnelles à la miniature (un « % » serait calculé sur le parent, pas sur elle).
    <span
      aria-hidden="true"
      style={{
        ...style,
        display: "flex",
        flexDirection: "column",
        gap: Math.max(2, Math.round(largeur * 0.08)),
        padding: Math.max(4, Math.round(largeur * 0.12)),
      }}
    >
      {ligne("70%", 5, "#1b2a4a")}
      {ligne("100%")}
      {ligne("85%")}
      {ligne("100%")}
      {ligne("60%")}
    </span>
  );
}

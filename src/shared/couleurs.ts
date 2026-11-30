// Couleurs pastel attribuées aux cours (voir maquettes, Réglages › Couleur des cours).

export const COULEURS_COURS = [
  { nom: "Ciel", hex: "#B5D4FF" },
  { nom: "Pêche", hex: "#FFCFA8" },
  { nom: "Rose", hex: "#FFC2D6" },
  { nom: "Lavande", hex: "#D6CCFF" },
  { nom: "Menthe", hex: "#C2EBDA" },
  { nom: "Citron", hex: "#FBEBA0" }, // en dernier : le jaune reste rare
] as const;

/** Gris neutre du cours « Non classé ». */
export const COULEUR_NON_CLASSE = "#D6DBE4";

/** Couleur du n-ième cours créé : on fait le tour de la palette. */
export function couleurPourIndex(index: number): string {
  return COULEURS_COURS[index % COULEURS_COURS.length].hex;
}

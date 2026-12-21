// Place d'une fiche dans son module, lue dans le bandeau de sa première page :
//
//     8                                                   ← grand numéro
//     Analyse et conception, module 1, fiche 8 sur 11     ← intitulé
//
// Les fichiers PC n'ont souvent pas de numéro dans leur nom : sans cela ils seraient rangés par ordre alphabétique.
// Le grand numéro passe avant celui de l'intitulé (des fiches portent « fiche 1 » partout, avec un grand numéro juste).
// Fonction pure, testée dans position.test.ts.

/** Fin de l'intitulé, en fin de ligne : « …, fiche 8 », « …, fiche 8 sur 11 » ou « …, fiche 8 · ⏱ 11 min ». */
const INTITULE = /^(.*),\s*fiche\s+(\d{1,3})(?:\s+sur\s+\d{1,3}|\s*·.*)?$/i;
/** Autre présentation, en haut de page : « 1 / 4 Fiche 3 — Les tables ». */
const ENTETE = /^(?:\d+\s*\/\s*\d+\s+)?fiche\s+(\d{1,3})\s+—\s/i;
/** Nombre de lignes au-dessus où chercher le grand numéro (un intitulé long tient sur plusieurs lignes). */
const LIGNES_INTITULE = 3;

/** Numéro de la fiche dans son module, ou null si la page n'a pas de bandeau. `texte` : texte de la page 1. */
export function positionDansLeModule(texte: string): number | null {
  const lignes = texte.split("\n").map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lignes.length; i++) {
    const entete = ENTETE.exec(lignes[i]);
    if (entete) return Number(entete[1]);
    const m = INTITULE.exec(lignes[i]);
    if (!m) continue;
    // Le grand numéro est collé au début de l'intitulé (« 1 Module 3, fiche 1 sur 20 »), ou au-dessus.
    for (let j = i; j >= Math.max(0, i - LIGNES_INTITULE); j--) {
      const grand = /^(\d{1,3})(?:\s+\p{L}.*)?$/u.exec(lignes[j]);
      if (grand) return Number(grand[1]);
    }
    return Number(m[2]);
  }
  return null;
}

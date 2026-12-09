// Outils purs de la recherche (testés dans requete.test.ts) :
// requête FTS5 sûre, recherche dans les titres, découpage des extraits surlignés.
import type { Chapitre, Cours } from "../library/arbre";

/** Minuscules et sans accents : « Clé » → « cle ». */
export function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/**
 * Transforme la saisie en requête FTS5 qui ne peut pas être mal interprétée :
 * chaque mot est mis entre guillemets (les caractères spéciaux * - : ( ) deviennent du texte)
 * et suivi de * pour trouver aussi les mots qui commencent ainsi (recherche pendant la frappe).
 * Tous les mots doivent être présents (ET implicite). Renvoie null si la saisie est vide.
 *   « clé prim » → "clé"* "prim"*
 */
export function requeteFts(saisie: string): string | null {
  const mots = saisie
    .split(/\s+/)
    .map((m) => m.replace(/"/g, "")) // un guillemet dans un mot fermerait la chaîne FTS5
    .filter((m) => m.length > 0);
  return mots.length ? mots.map((m) => `"${m}"*`).join(" ") : null;
}

export interface ResultatTitre {
  type: "cours" | "sous-module" | "chapitre";
  libelle: string;
  /** Chemin affiché sous le titre (vide pour un cours). */
  chemin: string;
  lien: string;
}

/** Cherche la saisie dans les noms de cours, de sous-modules et de chapitres (insensible aux accents). */
export function chercherTitres(
  arbre: Cours[],
  saisie: string,
  coursId: number | null,
  // Adresse du lecteur pour une fiche (version PC ou mobile selon le mode d'affichage).
  lienChapitre: (c: Chapitre) => string = (c) => `/chapitre/${c.id}`,
  max = 8,
): ResultatTitre[] {
  const mots = normaliser(saisie).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  const correspond = (texte: string) => {
    const t = normaliser(texte);
    return mots.every((m) => t.includes(m));
  };

  const resultats: ResultatTitre[] = [];
  for (const cours of arbre) {
    if (coursId !== null && cours.id !== coursId) continue;
    if (correspond(cours.libelle)) resultats.push({ type: "cours", libelle: cours.libelle, chemin: "", lien: `/cours/${cours.id}` });
    for (const sm of cours.sousModules) {
      if (!sm.nonClasse && correspond(sm.libelle)) {
        resultats.push({ type: "sous-module", libelle: sm.libelle, chemin: cours.libelle, lien: `/cours/${cours.id}#sm-${sm.id}` });
      }
      for (const c of sm.chapitres) {
        if (correspond(c.titre)) {
          resultats.push({ type: "chapitre", libelle: c.titre, chemin: `${cours.libelle} › ${sm.libelle}`, lien: lienChapitre(c) });
        }
      }
    }
  }
  return resultats.slice(0, max);
}

/** Marqueurs de début / fin de surlignage placés par snippet() (caractères invisibles, absents des PDF). */
export const DEBUT = "\u0001";
export const FIN = "\u0002";

/** « a␁mot␂b » → [{texte: "a"}, {texte: "mot", trouve: true}, {texte: "b"}] : affichable sans innerHTML. */
export function decouperExtrait(extrait: string): { texte: string; trouve: boolean }[] {
  const morceaux: { texte: string; trouve: boolean }[] = [];
  for (const partie of extrait.split(DEBUT)) {
    const [trouve, reste] = partie.includes(FIN) ? partie.split(FIN) : [null, partie];
    if (trouve !== null) morceaux.push({ texte: trouve, trouve: true });
    if (reste) morceaux.push({ texte: reste, trouve: false });
  }
  return morceaux;
}

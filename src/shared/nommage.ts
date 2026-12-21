// Noms affichés et ordre de tri des cours, sous-modules et chapitres.
// Fonctions pures (sans base ni disque) : testées dans nommage.test.ts.

/** Libellé affiché pour un dossier « Non classé » (nom_dossier vide en base). */
export const NON_CLASSE = "Non classé";

/**
 * Préfixe numéroté en début de nom : « Module 03 - », « 01. », « 2) », « 04 ».
 * Il faut un séparateur ou un espace après le numéro : « 3D Studio » n'est PAS numéroté.
 *   groupe 1 = le numéro, groupe 2 = le reste du nom.
 */
const PREFIXE = /^\s*(?:module\s*)?(\d+)(?:\s*[-–—._)]\s*|\s+)(.+)$/i;

export interface NomAnalyse {
  /** Numéro du préfixe, ou `null` si le nom n'est pas numéroté. */
  numero: number | null;
  /** Nom à afficher, sans le préfixe. */
  libelle: string;
}

/**
 * « Module 03 - DDL » → { numero: 3, libelle: "DDL" }.
 * Les « _ » des noms de fichiers deviennent des espaces : « LES_CLES_PRIMAIRES » → « LES CLES PRIMAIRES ».
 */
export function analyserNom(nom: string): NomAnalyse {
  const propre = nom.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  if (propre === "") return { numero: null, libelle: NON_CLASSE };
  const m = PREFIXE.exec(propre);
  if (!m) return { numero: null, libelle: propre };
  return { numero: Number(m[1]), libelle: m[2].trim() };
}

/** Ce dont le tri a besoin : le nom brut, l'ordre manuel éventuel (glisser-déposer) et la place dans le cours. */
export interface Triable {
  nom: string;
  ordre: number | null;
  /** Numéro de la fiche dans son module, lu dans le document (voir features/library/position.ts). */
  position?: number | null;
}

// Comparaison « humaine » en français : « é » = « e », majuscules ignorées, « 2 » avant « 10 ».
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

/**
 * Ordre d'affichage, à passer à `Array.sort` :
 *   1. « Non classé » toujours en dernier ;
 *   2. l'ordre manuel s'il existe (les éléments réordonnés passent avant les autres) ;
 *   3. la place dans le cours, écrite dans la fiche (les récaps et annexes, sans numéro, passent après) ;
 *   4. le numéro du préfixe (les noms numérotés passent avant les autres) ;
 *   5. l'ordre alphabétique du libellé.
 */
export function comparer(a: Triable, b: Triable): number {
  const aNonClasse = a.nom.trim() === "";
  const bNonClasse = b.nom.trim() === "";
  if (aNonClasse !== bNonClasse) return aNonClasse ? 1 : -1;

  const ordre = comparerNullables(a.ordre, b.ordre);
  if (ordre !== 0) return ordre;

  const position = comparerNullables(a.position ?? null, b.position ?? null);
  if (position !== 0) return position;

  const na = analyserNom(a.nom);
  const nb = analyserNom(b.nom);
  const numero = comparerNullables(na.numero, nb.numero);
  if (numero !== 0) return numero;

  return collator.compare(na.libelle, nb.libelle);
}

/** Compare deux nombres ; une valeur absente (`null`) passe après une valeur présente. */
function comparerNullables(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

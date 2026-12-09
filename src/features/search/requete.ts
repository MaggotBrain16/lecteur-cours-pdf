// Outils purs de la recherche (testés dans requete.test.ts) :
// lecture de la saisie, requête FTS5 sûre, recherche dans les titres et les notes, extraits surlignés.
//
// Syntaxe de la saisie (identique sur le PC et le téléphone) :
//   clé prim           → les deux mots, chacun au début d'un mot (« prim » trouve « primaire », pas « déprime ») ;
//   "clé primaire"     → l'expression exacte ;
//   -index             → sans le mot « index ».
import type { Chapitre, Cours } from "../library/arbre";
import type { Note } from "../sync/echange";

/** Minuscules et sans accents : « Clé » → « cle ». */
export function normaliser(texte: string): string {
  // Accents combinants U+0300–U+036F (\p{Diacritic} n'est pas fiable sous Hermes, le moteur JS du téléphone).
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Mots d'un texte déjà normalisé (lettres et chiffres). */
const motsDe = (t: string) => t.split(/[^a-z0-9œæ]+/).filter(Boolean);

/** La saisie découpée : mots (cherchés en début de mot), expressions exactes, mots exclus. */
export interface Saisie {
  mots: string[];
  expressions: string[];
  exclus: string[];
}

export function analyserSaisie(saisie: string): Saisie {
  const resultat: Saisie = { mots: [], expressions: [], exclus: [] };
  // « "une expression" », « -mot » ou « mot » ; un guillemet seul (pas encore fermé) reste dans le mot.
  for (const [, moins, expression, mot] of saisie.matchAll(/(-?)(?:"([^"]+)"|(\S+))/g)) {
    const texte = (expression ?? mot).replace(/"/g, "").trim();
    if (!texte) continue;
    if (moins) resultat.exclus.push(texte);
    else if (expression !== undefined && texte.includes(" ")) resultat.expressions.push(texte.replace(/\s+/g, " "));
    else resultat.mots.push(texte);
  }
  return resultat;
}

/**
 * Transforme la saisie en requête FTS5 qui ne peut pas être mal interprétée : chaque mot est mis entre guillemets
 * (les caractères spéciaux * - : ( ) deviennent du texte) et suivi de * (début de mot, recherche pendant la frappe) ;
 * une expression exacte reste entière, sans * ; un mot exclu devient « NOT ».
 * Renvoie null s'il n'y a rien à chercher (vide, ou seulement des exclusions).
 *   « clé prim » → "clé"* "prim"*      « "clé primaire" -index » → "clé primaire" NOT "index"*
 */
export function requeteFts(saisie: string): string | null {
  const { mots, expressions, exclus } = analyserSaisie(saisie);
  const positifs = [...expressions.map((e) => `"${e}"`), ...mots.map((m) => `"${m}"*`)];
  if (!positifs.length) return null;
  return [positifs.join(" "), ...exclus.map((m) => `NOT "${m}"*`)].join(" ");
}

/**
 * Test d'un texte (titre, note) contre la saisie, insensible aux accents. Renvoie un score (plus petit = meilleur)
 * ou null si le texte ne correspond pas : 0 si le texte commence par le premier mot cherché, 1 sinon.
 */
export function correspondance(saisie: Saisie, texte: string): number | null {
  const t = normaliser(texte);
  const mots = motsDe(t);
  const debutDeMot = (m: string) => mots.some((x) => x.startsWith(normaliser(m)));
  const plat = ` ${mots.join(" ")} `;
  if (!saisie.mots.every(debutDeMot)) return null;
  if (!saisie.expressions.every((e) => plat.includes(` ${motsDe(normaliser(e)).join(" ")} `))) return null;
  if (saisie.exclus.some(debutDeMot)) return null;
  const premier = saisie.expressions[0] ?? saisie.mots[0];
  return premier && t.startsWith(normaliser(premier)) ? 0 : 1;
}

/** Saisie vide (rien de positif à chercher). */
const vide = (s: Saisie) => !s.mots.length && !s.expressions.length;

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
  const analyse = analyserSaisie(saisie);
  if (vide(analyse)) return [];
  const resultats: (ResultatTitre & { score: number })[] = [];
  const correspond = (texte: string) => correspondance(analyse, texte);
  const ajouter = (r: ResultatTitre, score: number | null) => score !== null && resultats.push({ ...r, score });

  for (const cours of arbre) {
    if (coursId !== null && cours.id !== coursId) continue;
    ajouter({ type: "cours", libelle: cours.libelle, chemin: "", lien: `/cours/${cours.id}` }, correspond(cours.libelle));
    for (const sm of cours.sousModules) {
      if (!sm.nonClasse) {
        ajouter(
          { type: "sous-module", libelle: sm.libelle, chemin: cours.libelle, lien: `/cours/${cours.id}#sm-${sm.id}` },
          correspond(sm.libelle),
        );
      }
      for (const c of sm.chapitres) {
        ajouter(
          { type: "chapitre", libelle: c.titre, chemin: `${cours.libelle} › ${sm.libelle}`, lien: lienChapitre(c) },
          correspond(c.titre),
        );
      }
    }
  }
  // Les titres qui commencent par la recherche d'abord ; sinon l'ordre de la bibliothèque (tri stable).
  return resultats
    .sort((a, b) => a.score - b.score)
    .slice(0, max)
    .map(({ score: _score, ...r }) => r);
}

/** Notes qui correspondent à la saisie (suppressions exclues), les meilleures d'abord. */
export function chercherNotes(notes: Note[], saisie: string, max = 8): Note[] {
  const analyse = analyserSaisie(saisie);
  if (vide(analyse)) return [];
  return notes
    .filter((n) => !n.supprime)
    .map((n) => ({ n, score: correspondance(analyse, n.texte) }))
    .filter((x): x is { n: Note; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score || b.n.modifieLe - a.n.modifieLe)
    .slice(0, max)
    .map((x) => x.n);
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

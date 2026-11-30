// Recherche plein texte dans les PDF (table FTS5 `texte_page`).
import { db } from "./client";
import { DEBUT, FIN } from "../features/search/requete";

export interface ResultatTexte {
  chapitreId: number;
  page: number;
  /** Extrait autour du passage trouvé, passages encadrés par DEBUT / FIN. */
  extrait: string;
}

/**
 * `requete` doit venir de `requeteFts()` (déjà sécurisée).
 * Classement bm25 : les pages où les mots sont les plus présents d'abord.
 * Une copie identique d'un PDF à deux endroits donne deux résultats (un par emplacement).
 */
export async function chercherTexte(requete: string, coursId: number | null, max = 30): Promise<ResultatTexte[]> {
  return (await db()).select<ResultatTexte[]>(
    `SELECT c.id AS chapitreId, t.page,
            snippet(texte_page, 0, $3, $4, '…', 14) AS extrait
     FROM texte_page t
     JOIN chapitre c ON c.empreinte = t.empreinte
     JOIN sous_module s ON s.id = c.sous_module_id
     WHERE texte_page MATCH $1 AND ($2 IS NULL OR s.cours_id = $2)
     ORDER BY bm25(texte_page)
     LIMIT $5`,
    [requete, coursId, DEBUT, FIN, max],
  );
}

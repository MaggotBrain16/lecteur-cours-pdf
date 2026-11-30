// Texte des PDF (table FTS5 `texte_page`) et file d'indexation.
import { db, parLots } from "./client";

/** Un contenu à indexer : une empreinte (les copies identiques ne sont indexées qu'une fois) et un de ses fichiers. */
export interface AIndexer {
  empreinte: string;
  cheminRelatif: string;
}

/** Empreintes dont aucun chapitre n'a encore été indexé. */
export async function lireAIndexer(): Promise<AIndexer[]> {
  return (await db()).select<AIndexer[]>(`
    SELECT empreinte, MIN(chemin_relatif) AS cheminRelatif
    FROM chapitre
    GROUP BY empreinte
    HAVING MAX(indexe_le) IS NULL`);
}

/**
 * Enregistre le texte d'un PDF (une ligne par page) et le marque comme indexé.
 * `pages` peut être vide (PDF scanné sans texte, ou illisible) : il est quand même marqué, pour ne pas réessayer sans fin.
 */
export async function enregistrerTexte(empreinte: string, pages: string[], nbPages: number | null): Promise<void> {
  const base = await db();
  // On efface d'abord un éventuel texte partiel (indexation interrompue) : pas de doublon possible.
  await base.execute("DELETE FROM texte_page WHERE empreinte = $1", [empreinte]);
  await parLots(
    pages.map((contenu, i) => [contenu, empreinte, i + 1]).filter(([contenu]) => String(contenu).trim() !== ""),
    (m, v) => base.execute(`INSERT INTO texte_page (contenu, empreinte, page) VALUES ${m}`, v),
    50,
  );
  await base.execute("UPDATE chapitre SET indexe_le = $1, nb_pages = COALESCE($2, nb_pages) WHERE empreinte = $3", [
    Date.now(),
    nbPages,
    empreinte,
  ]);
}

/** Ré-indexation complète : tout le texte est effacé et tous les chapitres repassent « à indexer ». */
export async function toutReindexer(): Promise<void> {
  const base = await db();
  await base.execute("DELETE FROM texte_page");
  await base.execute("UPDATE chapitre SET indexe_le = NULL");
}

/** Nombre de contenus indexés / total (pour les réglages). */
export async function compterIndexation(): Promise<{ indexes: number; total: number }> {
  const [l] = await (await db()).select<{ indexes: number; total: number }[]>(`
    SELECT COUNT(*) FILTER (WHERE indexe) AS indexes, COUNT(*) AS total
    FROM (SELECT MAX(indexe_le) IS NOT NULL AS indexe FROM chapitre GROUP BY empreinte)`);
  return l;
}

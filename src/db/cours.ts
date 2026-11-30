// Modifications propres à un cours, et ordre manuel (glisser-déposer).
import { db } from "./client";

/**
 * Enregistre l'ordre choisi : le 1er id reçoit ordre = 0, le 2e ordre = 1…
 * Une seule requête : UPDATE … SET ordre = CASE id WHEN $1 THEN 0 WHEN $2 THEN 1 … END.
 * `table` est une valeur fixe du code (jamais une saisie) : l'insérer dans le SQL est sans risque.
 */
export async function definirOrdre(table: "cours" | "sous_module" | "chapitre", ids: number[]): Promise<void> {
  if (!ids.length) return;
  const cas = ids.map((_, i) => `WHEN $${i + 1} THEN ${i}`).join(" ");
  const liste = ids.map((_, i) => `$${i + 1}`).join(", ");
  await (await db()).execute(`UPDATE ${table} SET ordre = CASE id ${cas} END WHERE id IN (${liste})`, ids);
}

export async function definirCouleurCours(coursId: number, couleur: string): Promise<void> {
  await (await db()).execute("UPDATE cours SET couleur = $1 WHERE id = $2", [couleur, coursId]);
}

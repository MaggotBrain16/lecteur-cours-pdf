// Progression (statut, dernière page, dernière ouverture) et favoris d'un chapitre.
// Tout est indexé par empreinte : voir docs/02-modele-donnees.md.
import { db } from "./client";
import type { Statut } from "../features/library/arbre";

/** Crée la ligne de progression si besoin (UPSERT), en modifiant seulement la colonne voulue. */
async function upsert(empreinte: string, colonne: "statut" | "derniere_page" | "ouvert_le", valeur: unknown) {
  await (await db()).execute(
    `INSERT INTO progression (empreinte, ${colonne}) VALUES ($1, $2)
     ON CONFLICT (empreinte) DO UPDATE SET ${colonne} = excluded.${colonne}`,
    [empreinte, valeur],
  );
}

/** Dernière page lue, lue directement en base (l'arbre en mémoire peut avoir un temps de retard). */
export async function lireDernierePage(empreinte: string): Promise<number> {
  const lignes = await (await db()).select<{ p: number }[]>(
    "SELECT derniere_page AS p FROM progression WHERE empreinte = $1",
    [empreinte],
  );
  return lignes[0]?.p ?? 1;
}

export const definirStatut = (empreinte: string, statut: Statut) => upsert(empreinte, "statut", statut);
export const noterPage = (empreinte: string, page: number) => upsert(empreinte, "derniere_page", page);
export const noterOuverture = (empreinte: string) => upsert(empreinte, "ouvert_le", Date.now());

export async function definirFavori(empreinte: string, favori: boolean): Promise<void> {
  const base = await db();
  if (favori) {
    await base.execute("INSERT OR IGNORE INTO favori (empreinte, ajoute_le) VALUES ($1, $2)", [empreinte, Date.now()]);
  } else {
    await base.execute("DELETE FROM favori WHERE empreinte = $1", [empreinte]);
  }
}

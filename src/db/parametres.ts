// Lecture / écriture des réglages (table `parametre`, en clé → valeur).
import { db } from "./client";

/** Clés connues : le typage empêche les fautes de frappe. */
export type CleParametre = "racine" | "theme" | "double_page" | "partage_actif" | "partage_code" | "affichage_fiches";

/** Valeur du réglage, ou `null` s'il n'a jamais été enregistré. */
export async function lireParametre(cle: CleParametre): Promise<string | null> {
  const lignes = await (await db()).select<{ valeur: string }[]>(
    "SELECT valeur FROM parametre WHERE cle = $1",
    [cle],
  );
  return lignes[0]?.valeur ?? null;
}

/** Crée ou remplace le réglage. */
export async function ecrireParametre(cle: CleParametre, valeur: string): Promise<void> {
  await (await db()).execute(
    // UPSERT : insère, ou met à jour si la clé existe déjà.
    "INSERT INTO parametre (cle, valeur) VALUES ($1, $2) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur",
    [cle, valeur],
  );
}

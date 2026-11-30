// Modifications propres à un cours.
import { db } from "./client";

export async function definirCouleurCours(coursId: number, couleur: string): Promise<void> {
  await (await db()).execute("UPDATE cours SET couleur = $1 WHERE id = $2", [couleur, coursId]);
}

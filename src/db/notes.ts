// Notes attachées aux fiches (table `note`, migration 002). Synchronisées avec le téléphone : voir features/sync/echange.ts.
import { db } from "./client";
import { nouvelleNote, notesAEcrire, TEXTE_MAX, type Note } from "../features/sync/echange";

interface LigneNote {
  id: string;
  empreinte: string;
  texte: string;
  creeLe: number;
  modifieLe: number;
  supprime: number;
}

const COLONNES = "id, empreinte, texte, cree_le AS creeLe, modifie_le AS modifieLe, supprime";
const versNote = (l: LigneNote): Note => ({ ...l, supprime: l.supprime === 1 });

/** Notes visibles d'une fiche, de la plus ancienne à la plus récente. */
export async function lireNotes(empreinte: string): Promise<Note[]> {
  const lignes = await (await db()).select<LigneNote[]>(
    `SELECT ${COLONNES} FROM note WHERE empreinte = $1 AND supprime = 0 ORDER BY cree_le`,
    [empreinte],
  );
  return lignes.map(versNote);
}

/** Toutes les notes, suppressions comprises (pour le téléphone). */
export async function toutesLesNotes(): Promise<Note[]> {
  return (await (await db()).select<LigneNote[]>(`SELECT ${COLONNES} FROM note`)).map(versNote);
}

/** Nombre de notes visibles par fiche (empreinte → nombre), pour les pastilles des listes. */
export async function compterNotes(): Promise<Map<string, number>> {
  const lignes = await (await db()).select<{ empreinte: string; n: number }[]>(
    "SELECT empreinte, COUNT(*) AS n FROM note WHERE supprime = 0 GROUP BY empreinte",
  );
  return new Map(lignes.map((l) => [l.empreinte, l.n]));
}

/** Crée ou remplace une note (telle quelle : la date de modification est celle de la note). */
async function ecrire(n: Note): Promise<void> {
  await (await db()).execute(
    `INSERT INTO note (id, empreinte, texte, cree_le, modifie_le, supprime) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET empreinte = excluded.empreinte, texte = excluded.texte,
       modifie_le = excluded.modifie_le, supprime = excluded.supprime`,
    [n.id, n.empreinte, n.texte.slice(0, TEXTE_MAX), n.creeLe, n.modifieLe, n.supprime ? 1 : 0],
  );
}

export async function ajouterNote(empreinte: string, texte: string): Promise<Note> {
  const note = nouvelleNote(crypto.randomUUID(), empreinte, texte);
  await ecrire(note);
  return note;
}

export async function modifierNote(note: Note, texte: string): Promise<void> {
  await ecrire({ ...note, texte, modifieLe: Date.now() });
}

export async function supprimerNote(note: Note): Promise<void> {
  await ecrire({ ...note, texte: "", supprime: true, modifieLe: Date.now() });
}

/** Notes reçues de l'autre appareil : seules les nouvelles ou plus récentes sont écrites. */
export async function fusionnerNotes(recues: Note[]): Promise<number> {
  const aEcrire = notesAEcrire(await toutesLesNotes(), recues);
  for (const n of aEcrire) await ecrire(n);
  return aEcrire.length;
}

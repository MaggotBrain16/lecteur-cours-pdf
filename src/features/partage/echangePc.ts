// Côté PC des échanges avec le téléphone (voir features/sync/echange.ts) :
//   - publie l'état (ordre, place dans le cours, notes) que le téléphone lit sur /api/etat ;
//   - applique les opérations reçues du téléphone (ordre, notes ; les déplacements sont faits par le serveur Rust).
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { db } from "../../db/client";
import { definirOrdre, oublierOrdre } from "../../db/cours";
import { fusionnerNotes, toutesLesNotes } from "../../db/notes";
import { estOperation, type EtatPc, type Operation, type Ordre } from "../sync/echange";
import { partageActuel } from "./partage";

async function lireOrdre(): Promise<Ordre> {
  const base = await db();
  const [cours, sousModules, chapitres] = await Promise.all([
    base.select<{ nom: string; ordre: number }[]>("SELECT nom_dossier AS nom, ordre FROM cours WHERE ordre IS NOT NULL"),
    base.select<{ cours: string; nom: string; ordre: number }[]>(
      `SELECT co.nom_dossier AS cours, s.nom_dossier AS nom, s.ordre FROM sous_module s
       JOIN cours co ON co.id = s.cours_id WHERE s.ordre IS NOT NULL`,
    ),
    base.select<{ chemin: string; ordre: number }[]>(
      "SELECT chemin_relatif AS chemin, ordre FROM chapitre WHERE ordre IS NOT NULL",
    ),
  ]);
  return {
    cours: cours.map((c) => [c.nom, c.ordre]),
    sousModules: sousModules.map((s) => [s.cours, s.nom, s.ordre]),
    chapitres: chapitres.map((c) => [c.chemin, c.ordre]),
  };
}

async function lirePositions(): Promise<EtatPc["positions"]> {
  const lignes = await (await db()).select<{ chemin: string; position: number }[]>(
    "SELECT chemin_relatif AS chemin, position FROM chapitre WHERE position > 0",
  );
  return lignes.map((l) => [l.chemin, l.position]);
}

/** Met à jour l'état servi au téléphone (sans effet si le partage est arrêté). */
export async function publierEtat(): Promise<void> {
  if (!partageActuel()) return;
  const etat: EtatPc = { version: 1, notes: await toutesLesNotes(), ordre: await lireOrdre(), positions: await lirePositions() };
  await invoke("publier_etat_partage", { contenu: JSON.stringify(etat) });
}

/** Applique un ordre reçu : les noms deviennent des ids (ceux qui n'existent plus sont ignorés). */
async function appliquerOrdre(op: Extract<Operation, { type: "ordre" }>): Promise<void> {
  const base = await db();
  if (op.niveau === "cours") {
    const lignes = await base.select<{ id: number; cle: string }[]>("SELECT id, nom_dossier AS cle FROM cours");
    const ids = new Map(lignes.map((l) => [l.cle, l.id]));
    await definirOrdre("cours", op.cles.flatMap((c) => ids.get(c) ?? []));
  } else if (op.niveau === "sous_module") {
    const lignes = await base.select<{ id: number; cours: string; nom: string }[]>(
      "SELECT s.id, co.nom_dossier AS cours, s.nom_dossier AS nom FROM sous_module s JOIN cours co ON co.id = s.cours_id",
    );
    const ids = new Map(lignes.map((l) => [`${l.cours}\u0000${l.nom}`, l.id]));
    await definirOrdre("sous_module", op.cles.flatMap(([c, s]) => ids.get(`${c}\u0000${s}`) ?? []));
  } else {
    await definirOrdre("chapitre", await idsDesChapitres(op.cles));
  }
}

/** Ids des chapitres à ces chemins (ceux qui n'existent plus sont ignorés). */
async function idsDesChapitres(chemins: string[]): Promise<number[]> {
  const lignes = await (await db()).select<{ id: number; cle: string }[]>("SELECT id, chemin_relatif AS cle FROM chapitre");
  const ids = new Map(lignes.map((l) => [l.cle, l.id]));
  return chemins.flatMap((c) => ids.get(c) ?? []);
}

/** Applique les opérations du téléphone, dans l'ordre où elles ont été faites. Les invalides sont ignorées. */
export async function appliquerOperations(operations: unknown): Promise<void> {
  if (!Array.isArray(operations)) return;
  for (const op of operations.filter(estOperation)) {
    if (op.type === "note") await fusionnerNotes([op.note]);
    else if (op.type === "ordre") await appliquerOrdre(op);
    else if (op.type === "ordre_cours") await oublierOrdre(await idsDesChapitres(op.cles));
  }
}

/** Écoute les envois du téléphone ; `apres` est appelé une fois les changements écrits. Renvoie l'arrêt. */
export function ecouterTelephone(apres: () => void): () => void {
  const arret = listen<unknown>("partage://operations", (e) => {
    void appliquerOperations(e.payload).then(apres);
  });
  return () => void arret.then((stop) => stop());
}

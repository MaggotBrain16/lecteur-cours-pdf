// Orchestration : scan (Rust) → réconciliation → écriture en base, puis surveillance du dossier.
import { invoke } from "@tauri-apps/api/core";
import { watch } from "@tauri-apps/plugin-fs";
import { appliquerChangements, lireChapitresEnBase } from "../../db/chapitres";
import { fileUnique } from "../../shared/fileUnique";
import { reconcilier } from "./reconciliation";
import type { ScanResultat } from "./types";

/** Ce que la synchro signale à l'interface. */
export type EvenementSync =
  | { type: "termine"; fichiersIllisibles: string[] }
  | { type: "erreur"; message: string };

/**
 * Synchronise une première fois, puis à chaque changement dans `racine`.
 * Renvoie une fonction qui arrête la surveillance (à appeler au changement de dossier).
 * Lève une erreur si le dossier est introuvable.
 */
export async function demarrerSynchro(
  racine: string,
  notifier: (e: EvenementSync) => void,
): Promise<() => void> {
  await invoke("allow_root", { racine });

  // fileUnique : jamais deux synchros en même temps, les rafales d'événements sont regroupées.
  const synchroniser = fileUnique(async () => {
    try {
      const enBase = await lireChapitresEnBase();
      const connus = enBase.map(({ cheminRelatif, taille, mtime, empreinte }) => ({ cheminRelatif, taille, mtime, empreinte }));
      const resultat = await invoke<ScanResultat>("scan_root", { racine, connus });
      await appliquerChangements(reconcilier(enBase, resultat.fichiers));
      notifier({ type: "termine", fichiersIllisibles: resultat.erreurs });
    } catch (e) {
      // Une synchro ratée n'est pas bloquante : la prochaine (au prochain événement) réessaiera.
      notifier({ type: "erreur", message: String(e) });
    }
  });

  await synchroniser();
  // Quel que soit l'événement (ajout, renommage, suppression), on relance la même synchro.
  // delayMs : les événements reçus pendant 800 ms sont regroupés en un seul appel.
  return watch(racine, () => void synchroniser(), { recursive: true, delayMs: 800 });
}

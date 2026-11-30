// Réconciliation : compare ce qui est en base avec ce qui est sur le disque
// et en déduit les changements à appliquer. Fonction pure (testée dans reconciliation.test.ts).
import type { FichierScanne } from "./types";

/** Un chapitre tel qu'il est en base (avec les noms de ses dossiers, '' = Non classé). */
export interface ChapitreEnBase {
  id: number;
  cheminRelatif: string;
  empreinte: string;
  taille: number;
  mtime: number;
  titre: string;
  cours: string;
  sousModule: string;
}

export interface Changements {
  /** Fichiers nouveaux : à insérer. */
  aCreer: FichierScanne[];
  /** Chapitres existants dont quelque chose a changé (chemin, dossier, titre ou contenu). */
  aMettreAJour: { id: number; fichier: FichierScanne }[];
  /** Chapitres dont le fichier a disparu. */
  aSupprimer: number[];
  /** PDF remplacé par une nouvelle version au même endroit : la progression doit suivre. */
  empreintesRemplacees: { ancienne: string; nouvelle: string }[];
}

/**
 * Pour chaque fichier scanné, dans cet ordre :
 *   1. même chemin qu'un chapitre en base      → c'est lui (mis à jour seulement s'il a changé) ;
 *   2. même empreinte qu'un chapitre disparu   → il a été renommé ou déplacé : on garde son id ;
 *   3. sinon                                   → nouveau chapitre.
 * Les chapitres en base non retrouvés sont supprimés.
 */
export function reconcilier(enBase: ChapitreEnBase[], scannes: FichierScanne[]): Changements {
  const changements: Changements = { aCreer: [], aMettreAJour: [], aSupprimer: [], empreintesRemplacees: [] };
  const parChemin = new Map(enBase.map((c) => [c.cheminRelatif, c]));
  // Chapitres en base pas encore associés à un fichier du disque.
  const restants = new Map(enBase.map((c) => [c.id, c]));
  const sansChemin: FichierScanne[] = [];

  // Étape 1 : association par chemin.
  for (const fichier of scannes) {
    const existant = parChemin.get(fichier.cheminRelatif);
    if (!existant) {
      sansChemin.push(fichier);
      continue;
    }
    restants.delete(existant.id);
    if (aChange(existant, fichier)) changements.aMettreAJour.push({ id: existant.id, fichier });
    if (existant.empreinte !== fichier.empreinte) {
      changements.empreintesRemplacees.push({ ancienne: existant.empreinte, nouvelle: fichier.empreinte });
    }
  }

  // Étape 2 : association par empreinte, parmi les chapitres restants (= dont le chemin a disparu).
  const parEmpreinte = new Map<string, ChapitreEnBase[]>();
  for (const c of restants.values()) {
    const liste = parEmpreinte.get(c.empreinte) ?? [];
    liste.push(c);
    parEmpreinte.set(c.empreinte, liste);
  }
  for (const fichier of sansChemin) {
    // `shift()` : chaque chapitre disparu ne peut être réutilisé qu'une fois (cas des copies identiques).
    const deplace = parEmpreinte.get(fichier.empreinte)?.shift();
    if (deplace) {
      restants.delete(deplace.id);
      changements.aMettreAJour.push({ id: deplace.id, fichier });
    } else {
      changements.aCreer.push(fichier); // Étape 3 : nouveau.
    }
  }

  changements.aSupprimer = [...restants.keys()];
  return changements;
}

/** Vrai si le fichier scanné diffère du chapitre en base sur au moins un champ. */
function aChange(c: ChapitreEnBase, f: FichierScanne): boolean {
  return (
    c.cheminRelatif !== f.cheminRelatif ||
    c.empreinte !== f.empreinte ||
    c.taille !== f.taille ||
    c.mtime !== f.mtime ||
    c.titre !== f.titre ||
    c.cours !== (f.cours ?? "") ||
    c.sousModule !== (f.sousModule ?? "")
  );
}

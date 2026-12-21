// Construit l'arbre Cours → Sous-modules → Chapitres à partir des lignes de la base,
// et fournit les calculs dérivés (progression, favoris, reprise…). Fonctions pures, testées.
import type { LigneBibliotheque } from "../../db/bibliotheque";
import { analyserNom, comparer } from "../../shared/nommage";
import type { Version } from "./versions";

export type Statut = "non_lu" | "lu" | "a_revoir";

export const LIBELLES_STATUT: Record<Statut, string> = {
  non_lu: "Non lu",
  lu: "Lu",
  a_revoir: "À revoir",
};

export interface Progression {
  lus: number;
  total: number;
  /** Arrondi à l'entier : 0 à 100. */
  pourcentage: number;
}

export interface Chapitre {
  id: number;
  /** Titre affiché (préfixe numéroté masqué). */
  titre: string;
  cheminRelatif: string;
  empreinte: string;
  nbPages: number | null;
  /** Date d'indexation (texte + miniature), null si pas encore fait. */
  indexeLe: number | null;
  statut: Statut;
  dernierePage: number;
  ouvertLe: number | null;
  favori: boolean;
  sousModuleId: number;
  coursId: number;
  /** Version courte au format téléphone (dossier « mobile »), si elle existe. Voir versions.ts. */
  versionMobile: Version | null;
  /** Fiche du dossier « mobile » sans équivalent PC. */
  mobileSeul: boolean;
  /** Ordre choisi à la main (glisser-déposer), null sinon. */
  ordre: number | null;
  /** Place dans le module, écrite dans la fiche (« fiche 8 sur 11 »), null sinon. */
  position: number | null;
}

export interface SousModule {
  id: number;
  coursId: number;
  /** Nom réel du dossier ('' = Non classé), utile pour l'import. */
  nomDossier: string;
  libelle: string;
  /** PDF posé directement dans le cours (pas de dossier de sous-module). */
  nonClasse: boolean;
  chapitres: Chapitre[];
  progression: Progression;
}

export interface Cours {
  id: number;
  /** Nom réel du dossier ('' = Non classé), utile pour l'import. */
  nomDossier: string;
  libelle: string;
  couleur: string;
  /** PDF posés directement à la racine. */
  nonClasse: boolean;
  sousModules: SousModule[];
  progression: Progression;
}

/** Calcule la progression d'une liste de chapitres (seul le statut « lu » compte). */
export function progressionDe(chapitres: Chapitre[]): Progression {
  const lus = chapitres.filter((c) => c.statut === "lu").length;
  const total = chapitres.length;
  return { lus, total, pourcentage: total === 0 ? 0 : Math.round((lus * 100) / total) };
}

/** Regroupe les lignes en arbre trié (ordre manuel, puis place dans le cours, puis numéro, puis alphabétique). */
export function construireArbre(lignes: LigneBibliotheque[]): Cours[] {
  // Map : on regroupe par id, en gardant à côté le nom brut et l'ordre pour le tri.
  const cours = new Map<number, { nom: string; ordre: number | null; couleur: string; sm: Map<number, { nom: string; ordre: number | null; ch: { nom: string; ordre: number | null; position: number | null; c: Chapitre }[] }> }>();

  for (const l of lignes) {
    if (!cours.has(l.coursId)) cours.set(l.coursId, { nom: l.coursNom, ordre: l.coursOrdre, couleur: l.couleur, sm: new Map() });
    const co = cours.get(l.coursId)!;
    if (!co.sm.has(l.sousModuleId)) co.sm.set(l.sousModuleId, { nom: l.sousModuleNom, ordre: l.sousModuleOrdre, ch: [] });
    co.sm.get(l.sousModuleId)!.ch.push({
      nom: l.titre,
      ordre: l.ordre,
      position: l.position || null,
      c: {
        id: l.id,
        titre: analyserNom(l.titre).libelle,
        cheminRelatif: l.cheminRelatif,
        empreinte: l.empreinte,
        nbPages: l.nbPages,
        indexeLe: l.indexeLe,
        statut: l.statut,
        dernierePage: l.dernierePage,
        ouvertLe: l.ouvertLe,
        favori: Boolean(l.favori),
        sousModuleId: l.sousModuleId,
        coursId: l.coursId,
        versionMobile: null,
        mobileSeul: false,
        ordre: l.ordre,
        position: l.position || null, // 0 = « pas de numéro »
      },
    });
  }

  return [...cours.entries()]
    .sort(([, a], [, b]) => comparer(a, b))
    .map(([coursId, co]) => {
      const sousModules = [...co.sm.entries()]
        .sort(([, a], [, b]) => comparer(a, b))
        .map(([id, sm]): SousModule => {
          const chapitres = sm.ch.sort(comparer).map((x) => x.c);
          return {
            id,
            coursId,
            nomDossier: sm.nom,
            libelle: analyserNom(sm.nom).libelle,
            nonClasse: sm.nom === "",
            chapitres,
            progression: progressionDe(chapitres),
          };
        });
      return {
        id: coursId,
        nomDossier: co.nom,
        libelle: analyserNom(co.nom).libelle,
        couleur: co.couleur,
        nonClasse: co.nom === "",
        sousModules,
        progression: progressionDe(sousModules.flatMap((s) => s.chapitres)),
      };
    });
}

/** Tous les chapitres de l'arbre, dans l'ordre d'affichage. */
export function tousLesChapitres(arbre: Cours[]): Chapitre[] {
  return arbre.flatMap((c) => c.sousModules.flatMap((s) => s.chapitres));
}

/**
 * Où se trouve un chapitre, et ses voisins dans le sous-module (pour « précédent / suivant »).
 * `id` peut désigner la fiche PC ou sa version mobile : `fichier` est alors la version à lire.
 */
export function situerChapitre(arbre: Cours[], id: number) {
  for (const cours of arbre) {
    for (const sousModule of cours.sousModules) {
      const i = sousModule.chapitres.findIndex((c) => c.id === id || c.versionMobile?.id === id);
      if (i >= 0) {
        const chapitre = sousModule.chapitres[i];
        const enVersionMobile = chapitre.mobileSeul || chapitre.versionMobile?.id === id;
        return {
          cours,
          sousModule,
          chapitre,
          /** Le fichier lu : la fiche elle-même, ou sa version mobile. */
          fichier: chapitre.versionMobile?.id === id ? chapitre.versionMobile : (chapitre as Version),
          enVersionMobile,
          precedent: sousModule.chapitres[i - 1] ?? null,
          suivant: sousModule.chapitres[i + 1] ?? null,
        };
      }
    }
  }
  return null;
}

/** Les `n` chapitres ouverts le plus récemment. */
export function chapitresRecents(arbre: Cours[], n: number): Chapitre[] {
  return tousLesChapitres(arbre)
    .filter((c) => c.ouvertLe !== null)
    .sort((a, b) => b.ouvertLe! - a.ouvertLe!)
    .slice(0, n);
}

/** Chapitre voisin à ouvrir dans la même version que celle lue (mobile si elle existe). */
export function idVoisin(voisin: Chapitre, enVersionMobile: boolean): number {
  return enVersionMobile && voisin.versionMobile ? voisin.versionMobile.id : voisin.id;
}

/** Le chemin lisible d'un chapitre : « SQL › DDL la gestion… ». */
export function cheminLisible(arbre: Cours[], chapitre: Chapitre): string {
  const s = situerChapitre(arbre, chapitre.id);
  return s ? `${s.cours.libelle} › ${s.sousModule.libelle}` : "";
}

// Lecture de toute la bibliothèque en UNE requête (une ligne par chapitre).
// 500 chapitres = quelques dizaines de Ko : plus simple et plus rapide que des requêtes par écran.
import { db } from "./client";
import type { Statut } from "../features/library/arbre";

/** Une ligne de la requête : un chapitre avec son sous-module, son cours et sa progression. */
export interface LigneBibliotheque {
  id: number;
  titre: string;
  cheminRelatif: string;
  empreinte: string;
  nbPages: number | null;
  indexeLe: number | null;
  ordre: number | null;
  /** Place dans le module, lue dans la fiche (null = pas encore cherchée, 0 = aucune). */
  position: number | null;
  sousModuleId: number;
  sousModuleNom: string;
  sousModuleOrdre: number | null;
  coursId: number;
  coursNom: string;
  coursOrdre: number | null;
  couleur: string;
  statut: Statut;
  dernierePage: number;
  ouvertLe: number | null;
  favori: number; // 0 ou 1 (SQLite n'a pas de vrai booléen)
}

export async function lireBibliotheque(): Promise<LigneBibliotheque[]> {
  return (await db()).select<LigneBibliotheque[]>(`
    SELECT c.id, c.titre, c.chemin_relatif AS cheminRelatif, c.empreinte, c.nb_pages AS nbPages, c.indexe_le AS indexeLe, c.ordre, c.position,
           s.id AS sousModuleId, s.nom_dossier AS sousModuleNom, s.ordre AS sousModuleOrdre,
           co.id AS coursId, co.nom_dossier AS coursNom, co.ordre AS coursOrdre, co.couleur,
           COALESCE(p.statut, 'non_lu') AS statut,
           COALESCE(p.derniere_page, 1) AS dernierePage,
           p.ouvert_le AS ouvertLe,
           (f.empreinte IS NOT NULL) AS favori
    FROM chapitre c
    JOIN sous_module s ON s.id = c.sous_module_id
    JOIN cours co ON co.id = s.cours_id
    LEFT JOIN progression p ON p.empreinte = c.empreinte
    LEFT JOIN favori f ON f.empreinte = c.empreinte`);
}

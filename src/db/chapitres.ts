// Écriture de la bibliothèque (cours, sous-modules, chapitres) à partir d'une réconciliation.
//
// Pas de transaction : plugin-sql répartit les requêtes sur plusieurs connexions, BEGIN/COMMIT n'est pas fiable.
// Ce n'est pas grave : chaque étape est idempotente, une synchro interrompue est réparée par la suivante.
import { db, parLots } from "./client";
import type { ChapitreEnBase, Changements } from "../features/sync/reconciliation";
import type { FichierScanne } from "../features/sync/types";
import { COULEUR_NON_CLASSE, couleurPourIndex } from "../shared/couleurs";

/** Tous les chapitres en base, avec le nom de leurs dossiers (pour la réconciliation). */
export async function lireChapitresEnBase(): Promise<ChapitreEnBase[]> {
  return (await db()).select<ChapitreEnBase[]>(`
    SELECT c.id, c.chemin_relatif AS cheminRelatif, c.empreinte, c.taille, c.mtime, c.titre,
           co.nom_dossier AS cours, s.nom_dossier AS sousModule
    FROM chapitre c
    JOIN sous_module s ON s.id = c.sous_module_id
    JOIN cours co ON co.id = s.cours_id`);
}

/** Enregistre le nombre de pages (connu à la première ouverture ou à l'indexation). */
export async function definirNbPages(empreinte: string, nbPages: number): Promise<void> {
  await (await db()).execute("UPDATE chapitre SET nb_pages = $1 WHERE empreinte = $2", [nbPages, empreinte]);
}

/** Applique les changements en base, dans un ordre qui respecte les contraintes (dossiers avant chapitres). */
export async function appliquerChangements(ch: Changements): Promise<void> {
  const base = await db();
  const fichiers = [...ch.aCreer, ...ch.aMettreAJour.map((m) => m.fichier)];
  const sousModules = await assurerDossiers(fichiers);

  // 1. Suppressions.
  //    Un seul « ligne » contenant tous les ids d'un lot : les marqueurs deviennent « ($1, $2, $3) ».
  for (let i = 0; i < ch.aSupprimer.length; i += 500) {
    const ids = ch.aSupprimer.slice(i, i + 500);
    await parLots([ids], (m, v) => base.execute(`DELETE FROM chapitre WHERE id IN ${m}`, v));
  }

  // 2. Mises à jour (rares : renommages, déplacements, nouvelles versions).
  for (const { id, fichier: f } of ch.aMettreAJour) {
    await base.execute(
      `UPDATE chapitre SET sous_module_id = $1, chemin_relatif = $2, titre = $3, taille = $4, mtime = $5,
         -- contenu différent : il faudra ré-extraire le texte
         indexe_le = CASE WHEN empreinte = $6 THEN indexe_le END,
         nb_pages  = CASE WHEN empreinte = $6 THEN nb_pages END,
         position  = CASE WHEN empreinte = $6 THEN position END,
         empreinte = $6
       WHERE id = $7`,
      [sousModules.get(cleDossier(f)), f.cheminRelatif, f.titre, f.taille, f.mtime, f.empreinte, id],
    );
  }

  // 3. Créations, par lots de 100 lignes.
  await parLots(
    ch.aCreer.map((f) => [sousModules.get(cleDossier(f)), f.cheminRelatif, f.titre, f.empreinte, f.taille, f.mtime]),
    (m, v) =>
      base.execute(
        `INSERT INTO chapitre (sous_module_id, chemin_relatif, titre, empreinte, taille, mtime) VALUES ${m}`,
        v,
      ),
  );

  // 4. PDF remplacé : on COPIE progression et favori vers la nouvelle empreinte
  //    (copier plutôt que déplacer : une autre copie du fichier peut encore utiliser l'ancienne).
  for (const { ancienne, nouvelle } of ch.empreintesRemplacees) {
    await base.execute(
      `INSERT OR IGNORE INTO progression (empreinte, statut, derniere_page, ouvert_le)
       SELECT $2, statut, derniere_page, ouvert_le FROM progression WHERE empreinte = $1`,
      [ancienne, nouvelle],
    );
    await base.execute(
      `INSERT OR IGNORE INTO favori (empreinte, ajoute_le) SELECT $2, ajoute_le FROM favori WHERE empreinte = $1`,
      [ancienne, nouvelle],
    );
    // Les notes suivent la nouvelle version du fichier.
    await base.execute("UPDATE note SET empreinte = $2 WHERE empreinte = $1", [ancienne, nouvelle]);
  }

  // 5. Les dossiers devenus vides disparaissent (la cascade a déjà supprimé leurs chapitres).
  await base.execute("DELETE FROM sous_module WHERE id NOT IN (SELECT sous_module_id FROM chapitre)");
  await base.execute("DELETE FROM cours WHERE id NOT IN (SELECT cours_id FROM sous_module)");
}

/** Clé unique d'un sous-module : nom du cours + nom du sous-module ('' = Non classé). */
function cleDossier(f: { cours: string | null; sousModule: string | null }): string {
  // \u0000 ne peut pas apparaître dans un nom de dossier : séparateur sans ambiguïté.
  return `${f.cours ?? ""}\u0000${f.sousModule ?? ""}`;
}

/** Crée les cours et sous-modules manquants ; renvoie la table « clé de dossier → id du sous-module ». */
async function assurerDossiers(fichiers: FichierScanne[]): Promise<Map<string, number>> {
  const base = await db();

  // Cours : les nouveaux reçoivent la couleur suivante de la palette.
  const existants = await base.select<{ nom_dossier: string }[]>("SELECT nom_dossier FROM cours");
  const connus = new Set(existants.map((c) => c.nom_dossier));
  const nouveaux = [...new Set(fichiers.map((f) => f.cours ?? ""))].filter((nom) => !connus.has(nom));
  let index = existants.filter((c) => c.nom_dossier !== "").length;
  await parLots(
    nouveaux.map((nom) => [nom, nom === "" ? COULEUR_NON_CLASSE : couleurPourIndex(index++)]),
    (m, v) => base.execute(`INSERT OR IGNORE INTO cours (nom_dossier, couleur) VALUES ${m}`, v),
  );

  // Sous-modules : INSERT OR IGNORE grâce à la contrainte UNIQUE (cours_id, nom_dossier).
  const couples = [...new Map(fichiers.map((f) => [cleDossier(f), f])).values()];
  await parLots(
    couples.map((f) => [f.cours ?? "", f.sousModule ?? ""]),
    (m, v) =>
      base.execute(
        `INSERT OR IGNORE INTO sous_module (cours_id, nom_dossier)
         SELECT co.id, v.column2 FROM (VALUES ${m}) v JOIN cours co ON co.nom_dossier = v.column1`,
        v,
      ),
  );

  const lignes = await base.select<{ id: number; cours: string; sousModule: string }[]>(
    `SELECT s.id, co.nom_dossier AS cours, s.nom_dossier AS sousModule
     FROM sous_module s JOIN cours co ON co.id = s.cours_id`,
  );
  return new Map(lignes.map((l) => [cleDossier(l), l.id]));
}

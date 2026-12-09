// Fiches « mobile » : versions courtes, au format téléphone, rangées dans un dossier « mobile » à la racine,
// avec la même organisation que le reste (mobile/Cours/Module/fiche.pdf).
//
// Chaque fiche mobile est rattachée à sa fiche « PC » : une seule ligne, deux versions, même statut et même favori.
// Le rapprochement tolère les petites différences de noms :
//   - cours : « SQL avec SQL Server mobile » = « SQL avec SQL Server », « & » = « et », majuscules et accents ignorés ;
//   - module : même numéro (« Module 5 » = « Module 5 - DML l'extraction… »), sinon même nom ;
//   - fiche : même nom sans le préfixe numéroté (« 08 - Le diagramme de séquence » = « Le diagramme de séquence »).
// Une fiche mobile sans équivalent PC devient une fiche « mobile seulement », rangée au même endroit.
//
// Fichier identique dans l'app de bureau et l'app mobile. Fonctions pures, testées dans versions.test.ts.
import { analyserNom } from "../../shared/nommage";
import { progressionDe, type Chapitre, type Cours, type SousModule } from "./arbre";

/** Nom du dossier racine des fiches mobiles. */
export const DOSSIER_MOBILE = "mobile";

/** Fiches affichées : les deux versions, seulement les fiches PC, ou seulement les fiches mobiles. */
export type ModeAffichage = "les_deux" | "pc" | "mobile";
export const MODES_AFFICHAGE: { valeur: ModeAffichage; libelle: string }[] = [
  { valeur: "les_deux", libelle: "Les deux" },
  { valeur: "pc", libelle: "Fiches PC" },
  { valeur: "mobile", libelle: "Fiches mobiles" },
];
export function lireMode(valeur: string | null): ModeAffichage {
  return MODES_AFFICHAGE.some((m) => m.valeur === valeur) ? (valeur as ModeAffichage) : "les_deux";
}

/** Nom comparable : minuscules, sans accents, « & » = « et », sans « mobile » final, espaces simplifiés. */
export function normaliser(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " et ")
    .replace(/[_\s]+/g, " ")
    .trim()
    .replace(/\s+mobile$/, "")
    .trim();
}

/** Numéro d'un dossier de module : « Module 5 », « Module 05 - DDL », « 3. Les vues » → 5, 5, 3. */
function numeroDe(nom: string): number | null {
  const m = /^\s*(?:module\s*)?(\d+)(?!\d)/i.exec(nom);
  return m ? Number(m[1]) : null;
}

/** Nom de fiche comparable : sans extension ni préfixe numéroté. */
function nomDeFiche(nom: string): string {
  return normaliser(analyserNom(nom.replace(/\.[^./]+$/, "")).libelle);
}

/** Vrai si le cours est le dossier racine des fiches mobiles. */
function estDossierMobile(cours: Cours): boolean {
  return cours.nomDossier.trim().toLowerCase() === DOSSIER_MOBILE;
}

/**
 * Range les fiches du dossier « mobile » à côté de leur fiche PC (champ `versionMobile`),
 * ou comme fiches « mobile seulement » quand elles n'en ont pas. Le dossier « mobile » disparaît de l'arbre.
 */
export function rapprocherVersionsMobiles(arbre: Cours[]): Cours[] {
  const racineMobile = arbre.find(estDossierMobile);
  if (!racineMobile) return arbre;

  // Copie de travail : on ajoute des fiches et des dossiers sans modifier l'arbre reçu.
  const cours: Cours[] = arbre
    .filter((c) => c !== racineMobile)
    .map((c) => ({ ...c, sousModules: c.sousModules.map((s) => ({ ...s, chapitres: s.chapitres.map((ch) => ({ ...ch })) })) }));
  let prochainId = -1; // dossiers créés pour les fiches mobiles seulement : ids négatifs, jamais en base

  for (const fiche of racineMobile.sousModules.flatMap((s) => s.chapitres)) {
    // mobile/<Cours>/<Module>/…/<fiche>
    const morceaux = fiche.cheminRelatif.split("/");
    if (morceaux.length < 3) continue; // fiche posée directement dans « mobile » : on ne sait pas où la ranger
    const nomCours = morceaux[1];
    const nomModule = morceaux.length > 3 ? morceaux[2] : null;
    const nom = nomDeFiche(morceaux[morceaux.length - 1]);

    // 1. Le cours.
    let cible = cours.find((c) => !c.nonClasse && normaliser(c.nomDossier) === normaliser(nomCours));
    if (!cible) {
      cible = {
        id: prochainId--,
        nomDossier: nomCours,
        libelle: analyserNom(nomCours.replace(/\s+mobile\s*$/i, "")).libelle,
        couleur: racineMobile.couleur,
        nonClasse: false,
        sousModules: [],
        progression: progressionDe([]),
      };
      cours.push(cible);
    }

    // 2. Le module : même numéro, sinon même nom.
    const numero = nomModule === null ? null : numeroDe(nomModule);
    let module =
      nomModule === null
        ? cible.sousModules.find((s) => s.nonClasse)
        : cible.sousModules.find(
            (s) =>
              (numero !== null && numeroDe(s.nomDossier) === numero) ||
              normaliser(analyserNom(s.nomDossier).libelle) === normaliser(analyserNom(nomModule).libelle),
          );

    // 3. La fiche PC : dans le module, sinon ailleurs dans le cours si un seul nom correspond.
    const candidats = (module ? module.chapitres : cible.sousModules.flatMap((s) => s.chapitres)).filter(
      (c) => !c.mobileSeul && !c.versionMobile && normaliser(c.titre) === nom,
    );
    if (candidats.length === 1) {
      candidats[0].versionMobile = versionDe(fiche);
      continue;
    }

    // 4. Pas d'équivalent PC : fiche « mobile seulement », rangée au même endroit (dossier créé si besoin).
    if (!module) {
      module = {
        id: prochainId--,
        coursId: cible.id,
        nomDossier: nomModule ?? "",
        libelle: analyserNom(nomModule ?? "").libelle,
        nonClasse: nomModule === null,
        chapitres: [],
        progression: progressionDe([]),
      };
      cible.sousModules.push(module);
    }
    module.chapitres.push({
      ...fiche,
      titre: analyserNom(morceaux[morceaux.length - 1].replace(/\.[^./]+$/, "")).libelle,
      mobileSeul: true,
      versionMobile: null,
      sousModuleId: module.id,
      coursId: cible.id,
    });
  }

  return recalculer(cours);
}

function versionDe(fiche: Chapitre): Version {
  const { id, cheminRelatif, empreinte, nbPages, dernierePage, indexeLe } = fiche;
  return { id, cheminRelatif, empreinte, nbPages, dernierePage, indexeLe };
}

/** Le fichier d'une des versions d'une fiche. */
export type Version = Pick<Chapitre, "id" | "cheminRelatif" | "empreinte" | "nbPages" | "dernierePage" | "indexeLe">;

/** Garde les fiches du mode choisi ; les dossiers vides disparaissent. */
export function filtrerArbre(arbre: Cours[], mode: ModeAffichage): Cours[] {
  if (mode === "les_deux") return arbre;
  const garder = (c: Chapitre) => (mode === "pc" ? !c.mobileSeul : c.mobileSeul || c.versionMobile !== null);
  return recalculer(
    arbre.map((co) => ({ ...co, sousModules: co.sousModules.map((s) => ({ ...s, chapitres: s.chapitres.filter(garder) })) })),
  );
}

/** Retire les dossiers vides et recalcule les progressions. */
function recalculer(arbre: Cours[]): Cours[] {
  return arbre
    .map((co) => {
      const sousModules: SousModule[] = co.sousModules
        .filter((s) => s.chapitres.length > 0)
        .map((s) => ({ ...s, progression: progressionDe(s.chapitres) }));
      return { ...co, sousModules, progression: progressionDe(sousModules.flatMap((s) => s.chapitres)) };
    })
    .filter((co) => co.sousModules.length > 0);
}

/**
 * Id à ouvrir pour une fiche (l'adresse /chapitre/<id> désigne la version lue).
 * « Les deux » : la version de l'appareil (mobile sur le téléphone, PC sur l'ordinateur).
 */
export function idAOuvrir(c: Chapitre, mode: ModeAffichage, appareil: "pc" | "telephone"): number {
  if (!c.versionMobile) return c.id;
  if (mode === "mobile" || (mode === "les_deux" && appareil === "telephone")) return c.versionMobile.id;
  return c.id;
}

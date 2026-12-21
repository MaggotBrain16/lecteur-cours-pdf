import { describe, expect, it } from "vitest";
import type { LigneBibliotheque } from "../../db/bibliotheque";
import { construireArbre, idVoisin, situerChapitre, tousLesChapitres } from "./arbre";
import { filtrerArbre, idAOuvrir, normaliser, rangements, rapprocherVersionsMobiles } from "./versions";

let prochainId = 1;
/** Ligne de base pour un fichier à `chemin` (comme le scan : cours = 1er dossier, sous-module = 2e). */
function fichier(chemin: string, autres: Partial<LigneBibliotheque> = {}): LigneBibliotheque {
  const morceaux = chemin.split("/");
  const cours = morceaux.length > 1 ? morceaux[0] : "";
  const sm = morceaux.length > 2 ? morceaux[1] : "";
  const titre = morceaux.slice(2).join(" / ").replace(/\.pdf$/, "") || morceaux[morceaux.length - 1].replace(/\.pdf$/, "");
  const idCours = [...cours].reduce((a, c) => a + c.charCodeAt(0), 0);
  const idSm = idCours * 1000 + [...sm].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    id: prochainId++, titre, cheminRelatif: chemin, empreinte: chemin, nbPages: null, indexeLe: null, ordre: null, position: null,
    sousModuleId: idSm, sousModuleNom: sm, sousModuleOrdre: null, coursId: idCours, coursNom: cours, coursOrdre: null,
    couleur: "#fff", statut: "non_lu", dernierePage: 1, ouvertLe: null, favori: 0, ...autres,
  };
}

const lignes = [
  fichier("SQL avec SQL Server/Module 5 - DML  l'extraction de données/La projection.pdf", { statut: "lu" }),
  fichier("SQL avec SQL Server/Module 5 - DML  l'extraction de données/La jointure externe.pdf"),
  fichier("Analyse & Conception/Module 2 - UML/Le diagramme de séquence.pdf", { favori: 1 }),
  fichier("mobile/SQL avec SQL Server mobile/Module 5/La projection.pdf"),
  fichier("mobile/SQL avec SQL Server mobile/Module 5/Fiche récap.pdf"),
  fichier("mobile/Analyse et conception mobile/Module 2 - UML/08 - Le diagramme de séquence.pdf"),
  fichier("mobile/Réseau mobile/Module 1/Les adresses IP.pdf"),
];
const arbre = rapprocherVersionsMobiles(construireArbre(lignes));
const fiche = (titre: string) => tousLesChapitres(arbre).find((c) => c.titre === titre)!;

describe("normaliser", () => {
  it("ignore majuscules, accents, « & » et « mobile » final", () => {
    expect(normaliser("Analyse et conception mobile")).toBe(normaliser("Analyse & Conception"));
    expect(normaliser("SQL avec SQL Server mobile")).toBe("sql avec sql server");
    expect(normaliser("Le schéma")).toBe("le schema");
  });
});

describe("rapprocherVersionsMobiles", () => {
  it("retire le dossier « mobile » de l'arbre", () => {
    expect(arbre.map((c) => c.libelle)).not.toContain("mobile");
  });

  it("rattache une fiche mobile à sa fiche PC (cours « … mobile », module par numéro)", () => {
    expect(fiche("La projection").versionMobile?.cheminRelatif).toBe("mobile/SQL avec SQL Server mobile/Module 5/La projection.pdf");
    expect(fiche("La jointure externe").versionMobile).toBeNull();
  });

  it("ignore le préfixe numéroté et « & » / « et »", () => {
    expect(fiche("Le diagramme de séquence").versionMobile).not.toBeNull();
  });

  it("garde une fiche mobile sans équivalent comme « mobile seulement », dans le bon module", () => {
    const recap = fiche("Fiche récap");
    expect(recap.mobileSeul).toBe(true);
    const position = situerChapitre(arbre, recap.id)!;
    expect(position.sousModule.libelle).toBe("DML l'extraction de données");
  });

  it("crée le cours d'une fiche mobile dont le cours n'existe pas sur le PC", () => {
    const reseau = arbre.find((c) => c.libelle === "Réseau")!;
    expect(reseau.sousModules[0].chapitres.map((c) => c.titre)).toEqual(["Les adresses IP"]);
    expect(reseau.id).toBeLessThan(0);
  });

  it("met à jour les progressions (la fiche mobile seule compte dans le module)", () => {
    const sql = arbre.find((c) => c.libelle === "SQL avec SQL Server")!;
    expect(sql.progression).toEqual({ lus: 1, total: 3, pourcentage: 33 });
  });
});

describe("situerChapitre et versions", () => {
  it("trouve la fiche à partir de l'id de sa version mobile", () => {
    const projection = fiche("La projection");
    const position = situerChapitre(arbre, projection.versionMobile!.id)!;
    expect(position.chapitre).toBe(projection);
    expect(position.enVersionMobile).toBe(true);
    expect(position.fichier.cheminRelatif).toContain("mobile/");
    expect(situerChapitre(arbre, projection.id)!.enVersionMobile).toBe(false);
  });

  it("ouvre la version de l'appareil en mode « Les deux », sinon celle du mode", () => {
    const projection = fiche("La projection");
    expect(idAOuvrir(projection, "les_deux", "pc")).toBe(projection.id);
    expect(idAOuvrir(projection, "les_deux", "telephone")).toBe(projection.versionMobile!.id);
    expect(idAOuvrir(projection, "mobile", "pc")).toBe(projection.versionMobile!.id);
    expect(idAOuvrir(projection, "pc", "telephone")).toBe(projection.id);
    expect(idAOuvrir(fiche("La jointure externe"), "mobile", "pc")).toBe(fiche("La jointure externe").id);
  });

  it("reste dans la même version pour le chapitre voisin", () => {
    const projection = fiche("La projection");
    expect(idVoisin(projection, true)).toBe(projection.versionMobile!.id);
    expect(idVoisin(fiche("La jointure externe"), true)).toBe(fiche("La jointure externe").id);
  });
});

describe("filtrerArbre", () => {
  const titres = (a: typeof arbre) => tousLesChapitres(a).map((c) => c.titre).sort();

  it("« Fiches PC » : retire les fiches mobiles seulement", () => {
    expect(titres(filtrerArbre(arbre, "pc"))).toEqual(["La jointure externe", "La projection", "Le diagramme de séquence"]);
  });

  it("« Fiches mobiles » : garde les fiches qui ont une version mobile, et les dossiers non vides", () => {
    const mobile = filtrerArbre(arbre, "mobile");
    expect(titres(mobile)).toEqual(["Fiche récap", "La projection", "Le diagramme de séquence", "Les adresses IP"]);
    expect(mobile.map((c) => c.libelle)).toEqual(["Analyse & Conception", "SQL avec SQL Server", "Réseau"]);
  });

  it("« Les deux » : tout", () => {
    expect(filtrerArbre(arbre, "les_deux")).toBe(arbre);
  });
});

describe("rapprochement après un déplacement", () => {
  it("garde la version mobile d'une fiche PC rangée dans un autre module du même cours", () => {
    const a = rapprocherVersionsMobiles(
      construireArbre([
        fichier("SQL/Module 2 - Requêtes/La projection.pdf"),
        fichier("SQL/Module 5 - DML/La jointure.pdf"),
        fichier("mobile/SQL mobile/Module 5/La projection.pdf"),
      ]),
    );
    const projection = tousLesChapitres(a).find((c) => c.titre === "La projection")!;
    expect(projection.versionMobile).not.toBeNull();
    expect(tousLesChapitres(a).some((c) => c.mobileSeul)).toBe(false);
  });

  it("place une fiche mobile seulement selon son nom parmi les fiches PC", () => {
    const a = rapprocherVersionsMobiles(
      construireArbre([
        fichier("SQL/Module 1/01 - Intro.pdf"),
        fichier("SQL/Module 1/03 - Fin.pdf"),
        fichier("mobile/SQL mobile/Module 1/02 - Milieu.pdf"),
      ]),
    );
    expect(a[0].sousModules[0].chapitres.map((c) => c.titre)).toEqual(["Intro", "Milieu", "Fin"]);
  });
});

describe("rangements", () => {
  it("déplace la fiche PC et sa version mobile, dans le dossier mobile existant du cours", () => {
    const projection = fiche("La projection");
    expect(rangements(arbre, projection, "SQL avec SQL Server", "Module 6 - Vues")).toEqual([
      { empreinte: projection.empreinte, cheminRelatif: projection.cheminRelatif, dossier: ["SQL avec SQL Server", "Module 6 - Vues"] },
      {
        empreinte: projection.versionMobile!.empreinte,
        cheminRelatif: projection.versionMobile!.cheminRelatif,
        dossier: ["mobile", "SQL avec SQL Server mobile", "Module 6 - Vues"],
      },
    ]);
  });

  it("crée « <cours> mobile » quand le cours n'a pas encore de fiche mobile", () => {
    const recap = fiche("Fiche récap");
    expect(rangements(arbre, recap, "Java", "")).toEqual([
      { empreinte: recap.empreinte, cheminRelatif: recap.cheminRelatif, dossier: ["mobile", "Java mobile"] },
    ]);
  });
});

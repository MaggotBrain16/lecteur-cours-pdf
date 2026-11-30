import { describe, expect, it } from "vitest";
import { reconcilier, type ChapitreEnBase } from "./reconciliation";
import type { FichierScanne } from "./types";

// Fabriques de données de test : seuls les champs utiles sont précisés.
function scanne(cheminRelatif: string, empreinte: string, autres: Partial<FichierScanne> = {}): FichierScanne {
  const [cours, sousModule] = cheminRelatif.split("/");
  return { cheminRelatif, empreinte, taille: 10, mtime: 1, titre: "T", cours, sousModule, ...autres };
}
function enBase(id: number, f: FichierScanne): ChapitreEnBase {
  return { id, ...f, cours: f.cours ?? "", sousModule: f.sousModule ?? "" };
}

describe("reconcilier", () => {
  it("ne change rien si le disque est identique à la base", () => {
    const f = scanne("SQL/M1/a.pdf", "h1");
    expect(reconcilier([enBase(1, f)], [f])).toEqual({
      aCreer: [],
      aMettreAJour: [],
      aSupprimer: [],
      empreintesRemplacees: [],
    });
  });

  it("crée les nouveaux fichiers et supprime les disparus", () => {
    const ancien = scanne("SQL/M1/a.pdf", "h1");
    const nouveau = scanne("SQL/M1/b.pdf", "h2");
    const r = reconcilier([enBase(1, ancien)], [nouveau]);
    expect(r.aCreer).toEqual([nouveau]);
    expect(r.aSupprimer).toEqual([1]);
  });

  it("reconnaît un renommage par l'empreinte et garde l'id", () => {
    const avant = scanne("SQL/M1/a.pdf", "h1");
    const apres = scanne("SQL/M1/renommé.pdf", "h1", { titre: "renommé" });
    const r = reconcilier([enBase(7, avant)], [apres]);
    expect(r.aMettreAJour).toEqual([{ id: 7, fichier: apres }]);
    expect(r.aCreer).toEqual([]);
    expect(r.aSupprimer).toEqual([]);
  });

  it("reconnaît un déplacement vers un autre cours", () => {
    const avant = scanne("SQL/M1/a.pdf", "h1");
    const apres = scanne("Java/M2/a.pdf", "h1");
    const r = reconcilier([enBase(3, avant)], [apres]);
    expect(r.aMettreAJour).toEqual([{ id: 3, fichier: apres }]);
  });

  it("signale un PDF remplacé au même endroit pour reporter la progression", () => {
    const avant = scanne("SQL/M1/a.pdf", "h1");
    const apres = scanne("SQL/M1/a.pdf", "h2", { taille: 99 });
    const r = reconcilier([enBase(1, avant)], [apres]);
    expect(r.aMettreAJour).toEqual([{ id: 1, fichier: apres }]);
    expect(r.empreintesRemplacees).toEqual([{ ancienne: "h1", nouvelle: "h2" }]);
  });

  it("gère deux copies identiques sans doublon ni perte", () => {
    const copie1 = scanne("SQL/M1/a.pdf", "h1");
    const copie2 = scanne("Java/M1/a.pdf", "h1");
    // La première copie existe déjà ; la seconde est nouvelle.
    const r = reconcilier([enBase(1, copie1)], [copie1, copie2]);
    expect(r.aCreer).toEqual([copie2]);
    expect(r.aMettreAJour).toEqual([]);
    expect(r.aSupprimer).toEqual([]);
  });

  it("n'associe un chapitre disparu qu'à un seul fichier déplacé", () => {
    const avant = scanne("SQL/M1/a.pdf", "h1");
    const dest1 = scanne("A/M/a.pdf", "h1");
    const dest2 = scanne("B/M/a.pdf", "h1");
    const r = reconcilier([enBase(1, avant)], [dest1, dest2]);
    expect(r.aMettreAJour).toEqual([{ id: 1, fichier: dest1 }]);
    expect(r.aCreer).toEqual([dest2]);
  });

  it("met à jour un PDF qui passe de « Non classé » à un sous-module (même chemin impossible → déplacement)", () => {
    const avant = scanne("SQL/a.pdf", "h1", { sousModule: null });
    const apres = scanne("SQL/M1/a.pdf", "h1");
    const r = reconcilier([enBase(2, avant)], [apres]);
    expect(r.aMettreAJour).toEqual([{ id: 2, fichier: apres }]);
  });
});

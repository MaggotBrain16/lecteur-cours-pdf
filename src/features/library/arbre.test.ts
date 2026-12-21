import { describe, expect, it } from "vitest";
import type { LigneBibliotheque } from "../../db/bibliotheque";
import { chapitresRecents, construireArbre, progressionDe, situerChapitre } from "./arbre";

let prochainId = 1;
function ligne(cours: string, sm: string, titre: string, autres: Partial<LigneBibliotheque> = {}): LigneBibliotheque {
  // Ids stables dérivés des noms, pour que les lignes d'un même dossier se regroupent.
  const idCours = [...cours].reduce((a, c) => a + c.charCodeAt(0), 0);
  const idSm = idCours * 1000 + [...sm].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    id: prochainId++, titre, cheminRelatif: `${cours}/${sm}/${titre}.pdf`, empreinte: titre, nbPages: null, indexeLe: null, position: null, ordre: null,
    sousModuleId: idSm, sousModuleNom: sm, sousModuleOrdre: null, coursId: idCours, coursNom: cours, coursOrdre: null,
    couleur: "#fff", statut: "non_lu", dernierePage: 1, ouvertLe: null, favori: 0, ...autres,
  };
}

describe("construireArbre", () => {
  const arbre = construireArbre([
    ligne("SQL", "Module 03 - DDL", "Les index", { statut: "lu" }),
    ligne("SQL", "Module 03 - DDL", "La création des tables", { statut: "a_revoir" }),
    ligne("SQL", "Module 01 - Modélisation", "Les tables", { statut: "lu" }),
    ligne("", "", "Mémo Git"),
    ligne("Java", "", "Intro"),
    ligne("Java", "Module 01 - Les bases", "Variables"),
  ]);

  it("trie cours et sous-modules (numéro, alphabétique, Non classé à la fin) et masque les préfixes", () => {
    expect(arbre.map((c) => c.libelle)).toEqual(["Java", "SQL", "Non classé"]);
    expect(arbre[1].sousModules.map((s) => s.libelle)).toEqual(["Modélisation", "DDL"]);
    expect(arbre[0].sousModules.map((s) => [s.libelle, s.nonClasse])).toEqual([
      ["Les bases", false],
      ["Non classé", true],
    ]);
    expect(arbre[2].nonClasse).toBe(true);
  });

  it("calcule la progression par sous-module et par cours (seul « lu » compte)", () => {
    const sql = arbre[1];
    expect(sql.sousModules[1].progression).toEqual({ lus: 1, total: 2, pourcentage: 50 });
    expect(sql.progression).toEqual({ lus: 2, total: 3, pourcentage: 67 });
  });

  it("trie les chapitres par titre", () => {
    expect(arbre[1].sousModules[1].chapitres.map((c) => c.titre)).toEqual(["La création des tables", "Les index"]);
  });
});

describe("helpers", () => {
  it("progressionDe renvoie 0 % pour une liste vide", () => {
    expect(progressionDe([])).toEqual({ lus: 0, total: 0, pourcentage: 0 });
  });

  it("situerChapitre donne les voisins dans le sous-module", () => {
    const a = construireArbre([ligne("C", "M", "01 - A"), ligne("C", "M", "02 - B"), ligne("C", "M", "03 - C")]);
    const b = a[0].sousModules[0].chapitres[1];
    const s = situerChapitre(a, b.id)!;
    expect([s.precedent?.titre, s.chapitre.titre, s.suivant?.titre]).toEqual(["A", "B", "C"]);
    expect(situerChapitre(a, -1)).toBeNull();
  });

  it("chapitresRecents trie par dernière ouverture et ignore les jamais ouverts", () => {
    const a = construireArbre([
      ligne("C", "M", "vieux", { ouvertLe: 1 }),
      ligne("C", "M", "jamais"),
      ligne("C", "M", "récent", { ouvertLe: 5 }),
    ]);
    expect(chapitresRecents(a, 5).map((c) => c.titre)).toEqual(["récent", "vieux"]);
  });
});

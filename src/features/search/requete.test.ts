import { describe, expect, it } from "vitest";
import type { Cours } from "../library/arbre";
import { chercherTitres, decouperExtrait, DEBUT, FIN, normaliser, requeteFts } from "./requete";

describe("requeteFts", () => {
  it("met chaque mot entre guillemets avec un préfixe", () => {
    expect(requeteFts("  clé   prim ")).toBe('"clé"* "prim"*');
  });
  it("neutralise la syntaxe FTS5 (guillemets, opérateurs)", () => {
    expect(requeteFts('a"b NOT -c* (d)')).toBe('"ab"* "NOT"* "-c*"* "(d)"*');
  });
  it("renvoie null pour une saisie vide", () => {
    expect(requeteFts("   ")).toBeNull();
    expect(requeteFts('""')).toBeNull();
  });
});

describe("normaliser", () => {
  it("retire accents et majuscules", () => {
    expect(normaliser("Clé Élève Ça")).toBe("cle eleve ca");
  });
});

describe("chercherTitres", () => {
  const chapitre = (id: number, titre: string) => ({ id, titre }) as Cours["sousModules"][number]["chapitres"][number];
  const arbre = [
    {
      id: 1, libelle: "SQL", couleur: "", nonClasse: false, progression: { lus: 0, total: 0, pourcentage: 0 },
      sousModules: [
        { id: 10, coursId: 1, libelle: "DDL", nonClasse: false, progression: { lus: 0, total: 0, pourcentage: 0 },
          chapitres: [chapitre(100, "Les index"), chapitre(101, "La création des tables")] },
      ],
    },
    {
      id: 2, libelle: "Java", couleur: "", nonClasse: false, progression: { lus: 0, total: 0, pourcentage: 0 },
      sousModules: [
        { id: 20, coursId: 2, libelle: "Index des API", nonClasse: false, progression: { lus: 0, total: 0, pourcentage: 0 },
          chapitres: [chapitre(200, "Creation d'objets")] },
      ],
    },
  ] as Cours[];

  it("trouve chapitres et sous-modules sans tenir compte des accents", () => {
    expect(chercherTitres(arbre, "creation", null).map((r) => r.lien)).toEqual(["/chapitre/101", "/chapitre/200"]);
    expect(chercherTitres(arbre, "index", null).map((r) => [r.type, r.libelle])).toEqual([
      ["chapitre", "Les index"],
      ["sous-module", "Index des API"],
    ]);
  });

  it("exige tous les mots et respecte le filtre de cours", () => {
    expect(chercherTitres(arbre, "les tables", null).map((r) => r.libelle)).toEqual(["La création des tables"]);
    expect(chercherTitres(arbre, "index", 1).map((r) => r.libelle)).toEqual(["Les index"]);
  });

  it("donne le chemin complet", () => {
    expect(chercherTitres(arbre, "index", 1)[0].chemin).toBe("SQL › DDL");
  });
});

describe("decouperExtrait", () => {
  it("sépare le texte et les passages trouvés", () => {
    expect(decouperExtrait(`…un ${DEBUT}index${FIN} clustered ${DEBUT}trie${FIN}`)).toEqual([
      { texte: "…un ", trouve: false },
      { texte: "index", trouve: true },
      { texte: " clustered ", trouve: false },
      { texte: "trie", trouve: true },
    ]);
  });
});

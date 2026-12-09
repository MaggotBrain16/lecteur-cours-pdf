import { describe, expect, it } from "vitest";
import type { Cours } from "../library/arbre";
import { analyserSaisie, chercherNotes, chercherTitres, decouperExtrait, DEBUT, FIN, normaliser, requeteFts } from "./requete";
import { nouvelleNote } from "../sync/echange";

describe("requeteFts", () => {
  it("met chaque mot entre guillemets avec un préfixe", () => {
    expect(requeteFts("  clé   prim ")).toBe('"clé"* "prim"*');
  });
  it("neutralise la syntaxe FTS5 (guillemets, opérateurs)", () => {
    expect(requeteFts('a"b NOT c* (d)')).toBe('"ab"* "NOT"* "c*"* "(d)"*');
  });
  it("garde les expressions exactes entières et exclut les mots précédés de -", () => {
    expect(requeteFts('"clé  primaire" -index table')).toBe('"clé primaire" "table"* NOT "index"*');
    expect(requeteFts("-index")).toBeNull();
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
    expect(chercherTitres(arbre, "creation", null).map((r) => r.lien)).toEqual(["/chapitre/200", "/chapitre/101"]);
    expect(chercherTitres(arbre, "index", null).map((r) => r.type).sort()).toEqual(["chapitre", "sous-module"]);
  });

  it("exige tous les mots, en début de mot, et respecte le filtre de cours", () => {
    expect(chercherTitres(arbre, "des tab", null).map((r) => r.libelle)).toEqual(["La création des tables"]);
    expect(chercherTitres(arbre, "ables", null)).toEqual([]); // « ables » n'est le début d'aucun mot
    expect(chercherTitres(arbre, "index", 1).map((r) => r.libelle)).toEqual(["Les index"]);
  });

  it("comprend expressions exactes et exclusions", () => {
    expect(chercherTitres(arbre, '"des tables"', null).map((r) => r.libelle)).toEqual(["La création des tables"]);
    expect(chercherTitres(arbre, '"creation tables"', null)).toEqual([]);
    expect(chercherTitres(arbre, "creation -tables", null).map((r) => r.libelle)).toEqual(["Creation d'objets"]);
  });

  it("classe d'abord les titres qui commencent par la recherche", () => {
    expect(chercherTitres(arbre, "index", null).map((r) => r.libelle)).toEqual(["Index des API", "Les index"]);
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

describe("analyserSaisie", () => {
  it("sépare mots, expressions et exclusions", () => {
    expect(analyserSaisie(' sql "clé primaire" -vue "seul" ')).toEqual({
      mots: ["sql", "seul"],
      expressions: ["clé primaire"],
      exclus: ["vue"],
    });
  });
});

describe("chercherNotes", () => {
  it("cherche dans le texte des notes, sans les notes supprimées", () => {
    const notes = [
      nouvelleNote("a", "e", "Penser à revoir la clé étrangère", 1),
      nouvelleNote("b", "e", "Clé primaire : unique", 2),
      { ...nouvelleNote("c", "e", "clé supprimée", 3), supprime: true },
    ];
    expect(chercherNotes(notes, "cle").map((n) => n.id)).toEqual(["b", "a"]);
    expect(chercherNotes(notes, "cle -primaire").map((n) => n.id)).toEqual(["a"]);
  });
});

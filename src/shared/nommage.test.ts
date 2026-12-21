import { describe, expect, it } from "vitest";
import { analyserNom, comparer, NON_CLASSE, type Triable } from "./nommage";

describe("analyserNom", () => {
  it.each([
    ["Module 03 - DDL la gestion", 3, "DDL la gestion"],
    ["module 1 – Bases", 1, "Bases"],
    ["01 - Les tables", 1, "Les tables"],
    ["02. Les clés", 2, "Les clés"],
    ["4) Index", 4, "Index"],
    ["10 Jointures", 10, "Jointures"],
  ])("« %s » → %i, « %s »", (nom, numero, libelle) => {
    expect(analyserNom(nom)).toEqual({ numero, libelle });
  });

  it("garde tel quel un nom sans préfixe", () => {
    expect(analyserNom("Transact SQL")).toEqual({ numero: null, libelle: "Transact SQL" });
  });

  it("ne prend pas un nombre collé à un mot pour un préfixe", () => {
    expect(analyserNom("3D Studio")).toEqual({ numero: null, libelle: "3D Studio" });
  });

  it("ne vide pas un nom fait uniquement d'un nombre", () => {
    expect(analyserNom("1984")).toEqual({ numero: null, libelle: "1984" });
  });

  it("remplace les « _ » des noms de fichiers par des espaces", () => {
    expect(analyserNom("LES_CLES_PRIMAIRES")).toEqual({ numero: null, libelle: "LES CLES PRIMAIRES" });
    expect(analyserNom("01_Les__tables")).toEqual({ numero: 1, libelle: "Les tables" });
  });

  it("affiche « Non classé » pour un nom vide", () => {
    expect(analyserNom("")).toEqual({ numero: null, libelle: NON_CLASSE });
  });
});

describe("comparer", () => {
  const t = (nom: string, ordre: number | null = null): Triable => ({ nom, ordre });
  const trier = (liste: Triable[]) => [...liste].sort(comparer).map((e) => e.nom);

  it("trie par numéro de préfixe, pas par texte (2 avant 10)", () => {
    expect(trier([t("Module 10 - Z"), t("Module 2 - A"), t("Module 01 - B")])).toEqual([
      "Module 01 - B",
      "Module 2 - A",
      "Module 10 - Z",
    ]);
  });

  it("met les noms numérotés avant les autres, puis l'alphabétique sans tenir compte des accents", () => {
    expect(trier([t("éléments"), t("Bases"), t("01 - Intro"), t("Arbres")])).toEqual([
      "01 - Intro",
      "Arbres",
      "Bases",
      "éléments",
    ]);
  });

  it("respecte l'ordre manuel en priorité", () => {
    expect(trier([t("01 - A"), t("02 - B", 0), t("03 - C", 1)])).toEqual(["02 - B", "03 - C", "01 - A"]);
  });

  it("suit la place dans le cours, puis met les fiches sans numéro à la fin", () => {
    const p = (nom: string, position: number | null, ordre: number | null = null): Triable => ({ nom, ordre, position });
    const liste = [p("Agilité", 8), p("Fiche récap", null), p("Le projet", 1), p("Conclusion", 11)];
    expect(trier(liste)).toEqual(["Le projet", "Agilité", "Conclusion", "Fiche récap"]);
    expect(trier([...liste, p("Déplacée à la main", 9, 0)])[0]).toBe("Déplacée à la main");
  });

  it("met toujours « Non classé » à la fin, même avec un ordre manuel", () => {
    expect(trier([t("", 0), t("Zoologie"), t("01 - A")])).toEqual(["01 - A", "Zoologie", ""]);
  });
});

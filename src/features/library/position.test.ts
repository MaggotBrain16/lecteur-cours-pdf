import { describe, expect, it } from "vitest";
import { positionDansLeModule } from "./position";

describe("positionDansLeModule", () => {
  it.each([
    ["grand numéro au-dessus", "1 / 4 Analyse — Agilité \nCe qui n’apporte rien \n8 \nAnalyse et conception, module 1, fiche 8 sur 11 \nAgilité", 8],
    ["grand numéro collé", "Lettres, chiffres, _ \n1 Module 3, fiche 1 sur 20 \nLa création des tables", 1],
    ["sans total", "12 \nUML, fiche 12 \nLe diagramme", 12],
    ["avec une durée", "fin. \n10 \nAngular, module 1, fiche 10 · ⏱ 21 min \nWebpack", 10],
    ["en-tête « Fiche N — titre »", "1 / 5 Fiche 3 — Les clés secondaires \nDéfinition", 3],
  ])("%s", (_nom, texte, attendu) => {
    expect(positionDansLeModule(texte)).toBe(attendu);
  });

  it("préfère le grand numéro quand l'intitulé dit autre chose", () => {
    expect(positionDansLeModule("bloquer l’activité \n9 \nSécurité web, module 3, fiche 1 \nConclusion")).toBe(9);
  });

  it("se rabat sur l'intitulé sans grand numéro", () => {
    expect(positionDansLeModule("Du texte \nUML, fiche 4 sur 12 \nLe diagramme")).toBe(4);
  });

  it("ignore une fiche citée dans le texte, et les pages sans bandeau", () => {
    expect(positionDansLeModule("Le détail est dans la fiche 7, la suite plus loin")).toBeNull();
    expect(positionDansLeModule("Fiche récap - Le projet \nVoir fiche 6")).toBeNull();
    expect(positionDansLeModule("")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { estOperation, lireEtat, notesAEcrire, nouvelleNote, TEXTE_MAX } from "./echange";

const note = (id: string, modifieLe: number, texte = "t") => ({ ...nouvelleNote(id, "e1", texte, 1), modifieLe });

describe("notesAEcrire", () => {
  it("écrit les notes nouvelles ou plus récentes, garde la version locale sinon", () => {
    const locales = [note("a", 10), note("b", 10)];
    const recues = [note("a", 20, "plus récente"), note("b", 5, "ancienne"), note("c", 1, "nouvelle")];
    expect(notesAEcrire(locales, recues).map((n) => n.texte)).toEqual(["plus récente", "nouvelle"]);
  });

  it("ne réécrit pas une note identique", () => {
    expect(notesAEcrire([note("a", 10)], [note("a", 10)])).toEqual([]);
  });

  it("une suppression plus récente l'emporte", () => {
    const supprimee = { ...note("a", 30), supprime: true };
    expect(notesAEcrire([note("a", 10)], [supprimee])).toEqual([supprimee]);
  });
});

describe("estOperation", () => {
  it("accepte les opérations bien formées", () => {
    expect(estOperation({ type: "note", note: note("a", 1) })).toBe(true);
    expect(estOperation({ type: "ordre", niveau: "chapitre", cles: ["SQL/M1/a.pdf"] })).toBe(true);
    expect(estOperation({ type: "ordre", niveau: "sous_module", cles: [["SQL", "M1"]] })).toBe(true);
    expect(estOperation({ type: "ordre_cours", cles: ["SQL/M1/a.pdf"] })).toBe(true);
  });

  it("refuse le reste", () => {
    expect(estOperation(null)).toBe(false);
    expect(estOperation({ type: "supprimer_tout" })).toBe(false);
    expect(estOperation({ type: "note", note: { ...note("a", 1), texte: "x".repeat(TEXTE_MAX + 1) } })).toBe(false);
    expect(estOperation({ type: "note", note: { ...note("a", 1), supprime: "oui" } })).toBe(false);
    expect(estOperation({ type: "ordre", niveau: "chapitre", cles: [42] })).toBe(false);
    expect(estOperation({ type: "ordre_cours", cles: [42] })).toBe(false);
    expect(estOperation({ type: "ordre", niveau: "sous_module", cles: [["SQL"]] })).toBe(false);
    expect(estOperation({ type: "ordre", niveau: "table", cles: [] })).toBe(false);
  });
});

describe("lireEtat", () => {
  it("garde ce qui est valide et ignore le reste", () => {
    const etat = lireEtat({
      notes: [note("a", 1), { id: 3 }],
      ordre: { cours: [["SQL", 0], ["Java"]], chapitres: [["SQL/M1/a.pdf", 2]] },
      positions: [["SQL/M1/a.pdf", 8], ["SQL/M1/b.pdf", 0], ["x"]],
    });
    expect(etat.notes).toHaveLength(1);
    expect(etat.positions).toEqual([["SQL/M1/a.pdf", 8]]);
    expect(etat.ordre).toEqual({ cours: [["SQL", 0]], sousModules: [], chapitres: [["SQL/M1/a.pdf", 2]] });
  });

  it("supporte un état vide ou invalide", () => {
    expect(lireEtat({}).notes).toEqual([]);
    expect(lireEtat({}).positions).toEqual([]); // PC trop ancien
    expect(lireEtat("n'importe quoi").ordre.cours).toEqual([]);
  });
});

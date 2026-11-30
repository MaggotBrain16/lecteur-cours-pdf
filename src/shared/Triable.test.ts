import { describe, expect, it } from "vitest";
import { ordreAffiche } from "./Triable";

describe("ordreAffiche", () => {
  it("garde l'ordre choisi au glisser-déposer tant que les éléments sont les mêmes", () => {
    expect(ordreAffiche([3, 1, 2], [1, 2, 3])).toEqual([3, 1, 2]);
  });
  it("n'affiche jamais un identifiant périmé quand la liste change (autre cours affiché)", () => {
    expect(ordreAffiche([3, 1, 2], [7, 8])).toEqual([7, 8]);
  });
  it("suit la base quand un élément est ajouté ou retiré", () => {
    expect(ordreAffiche([3, 1, 2], [1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
    expect(ordreAffiche([3, 1, 2], [1, 2])).toEqual([1, 2]);
  });
  it("utilise l'ordre reçu tant que rien n'a été déplacé", () => {
    expect(ordreAffiche(null, [5, 6])).toEqual([5, 6]);
  });
});

import { describe, expect, it } from "vitest";
import { fileUnique } from "./fileUnique";

/** Une tâche qu'on termine à la main, pour contrôler le déroulement du test. */
function tacheControlee() {
  let appels = 0;
  let terminer: () => void = () => {};
  const tache = () => {
    appels++;
    return new Promise<void>((resolve) => (terminer = resolve));
  };
  return { tache, appels: () => appels, terminer: () => terminer() };
}

const attendre = () => new Promise((r) => setTimeout(r, 0));

describe("fileUnique", () => {
  it("ne lance pas deux exécutions en parallèle et regroupe les demandes en une seule relance", async () => {
    const t = tacheControlee();
    const demander = fileUnique(t.tache);
    const fin = demander();
    demander();
    demander();
    expect(t.appels()).toBe(1);
    t.terminer();
    await attendre();
    expect(t.appels()).toBe(2); // une seule relance pour les deux demandes
    t.terminer();
    await fin;
    expect(t.appels()).toBe(2);
  });

  it("libère le verrou même si la tâche échoue", async () => {
    let appels = 0;
    const demander = fileUnique(async () => {
      appels++;
      throw new Error("boum");
    });
    await expect(demander()).rejects.toThrow("boum");
    await expect(demander()).rejects.toThrow("boum");
    expect(appels).toBe(2);
  });
});

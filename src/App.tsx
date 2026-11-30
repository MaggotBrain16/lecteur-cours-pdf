// Composant racine. Écran provisoire : choix du dossier + état de la synchro.
// Il sera remplacé par la vraie bibliothèque (branche feat/bibliotheque).
import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { db } from "./db/client";
import { ecrireParametre, lireParametre } from "./db/parametres";
import { demarrerSynchro, type EvenementSync } from "./features/sync/synchro";

export default function App() {
  const [racine, setRacine] = useState<string | null>(null);
  const [etat, setEtat] = useState("Chargement…");

  // Au démarrage : relire le dossier enregistré.
  useEffect(() => {
    lireParametre("racine").then((r) => (r ? setRacine(r) : setEtat("Aucun dossier choisi")));
  }, []);

  // Dès qu'on connaît le dossier : synchroniser puis surveiller. Le `return` arrête la surveillance.
  useEffect(() => {
    if (!racine) return;
    let arreter: (() => void) | undefined;
    const surEvenement = async (e: EvenementSync) => {
      if (e.type === "erreur") return setEtat(`Erreur : ${e.message}`);
      const [n] = await (await db()).select<{ n: number }[]>("SELECT COUNT(*) AS n FROM chapitre");
      setEtat(`${n.n} chapitres${e.fichiersIllisibles.length ? `, ${e.fichiersIllisibles.length} illisibles` : ""}`);
    };
    demarrerSynchro(racine, surEvenement)
      .then((stop) => (arreter = stop))
      .catch((e) => setEtat(`Dossier introuvable : ${e}`));
    return () => arreter?.();
  }, [racine]);

  async function choisirDossier() {
    const choix = await open({ directory: true, title: "Choisis ton dossier de cours" });
    if (typeof choix !== "string") return; // annulé
    await ecrireParametre("racine", choix);
    setRacine(choix);
  }

  return (
    <main>
      <h1>Révisions</h1>
      <p>{racine ?? "—"}</p>
      <p role="status">{etat}</p>
      <button type="button" onClick={choisirDossier}>
        Choisir mon dossier de cours
      </button>
    </main>
  );
}

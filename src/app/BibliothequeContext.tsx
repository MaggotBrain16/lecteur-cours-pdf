// État global de l'app : dossier racine, arbre de la bibliothèque, synchro, thème.
// Un seul contexte suffit pour une app de cette taille (pas besoin de Redux / Zustand).
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { lireBibliotheque } from "../db/bibliotheque";
import { ecrireParametre, lireParametre } from "../db/parametres";
import { construireArbre, type Cours } from "../features/library/arbre";
import { demarrerSynchro } from "../features/sync/synchro";
import { useTheme, type Theme } from "./theme";

export type EtatApp = "chargement" | "sans-dossier" | "introuvable" | "pret";

interface ValeurBibliotheque {
  etat: EtatApp;
  racine: string | null;
  arbre: Cours[];
  /** Avancement du calcul des empreintes ({0, 0} au repos). */
  scan: { fait: number; total: number };
  /** Fichiers qui n'ont pas pu être lus au dernier scan. */
  fichiersIllisibles: string[];
  /** Relit la base (après un changement de statut, de favori…). */
  recharger: () => Promise<void>;
  /** Ouvre le sélecteur de dossier et démarre la synchro sur le dossier choisi. */
  choisirDossier: () => Promise<void>;
  theme: Theme;
  changerTheme: (t: Theme) => void;
}

const Contexte = createContext<ValeurBibliotheque | null>(null);

/** Accès au contexte depuis n'importe quel composant. */
export function useBibliotheque(): ValeurBibliotheque {
  const valeur = useContext(Contexte);
  if (!valeur) throw new Error("useBibliotheque doit être utilisé sous <BibliothequeProvider>");
  return valeur;
}

export function BibliothequeProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatApp>("chargement");
  const [racine, setRacine] = useState<string | null>(null);
  const [arbre, setArbre] = useState<Cours[]>([]);
  const [scan, setScan] = useState({ fait: 0, total: 0 });
  const [fichiersIllisibles, setFichiersIllisibles] = useState<string[]>([]);
  const [theme, changerTheme] = useTheme();

  const recharger = useCallback(async () => {
    setArbre(construireArbre(await lireBibliotheque()));
  }, []);

  // Démarrage : relire le dossier enregistré et afficher tout de suite ce qui est en base.
  useEffect(() => {
    lireParametre("racine").then((r) => {
      if (!r) return setEtat("sans-dossier");
      setRacine(r);
      void recharger();
    });
  }, [recharger]);

  // Barre de progression du scan (événements envoyés par Rust).
  useEffect(() => {
    const arret = listen<{ fait: number; total: number }>("scan://progression", (e) =>
      // Une fois fini, on revient à {0, 0} pour masquer la barre.
      setScan(e.payload.fait >= e.payload.total ? { fait: 0, total: 0 } : e.payload),
    );
    return () => void arret.then((stop) => stop());
  }, []);

  // Synchro + surveillance du dossier, relancées à chaque changement de dossier.
  useEffect(() => {
    if (!racine) return;
    let arreter: (() => void) | undefined;
    let annule = false;
    demarrerSynchro(racine, (e) => {
      if (e.type === "termine") {
        setFichiersIllisibles(e.fichiersIllisibles);
        void recharger();
      }
    })
      .then((stop) => {
        if (annule) return stop(); // le composant a changé de dossier entre-temps
        arreter = stop;
        setEtat("pret");
      })
      .catch(() => setEtat("introuvable"));
    return () => {
      annule = true;
      arreter?.();
    };
  }, [racine, recharger]);

  const choisirDossier = useCallback(async () => {
    const choix = await open({ directory: true, title: "Choisis ton dossier de cours" });
    if (typeof choix !== "string") return; // l'utilisateur a annulé
    await ecrireParametre("racine", choix);
    setEtat("chargement");
    setRacine(choix);
  }, []);

  return (
    <Contexte.Provider
      value={{ etat, racine, arbre, scan, fichiersIllisibles, recharger, choisirDossier, theme, changerTheme }}
    >
      {children}
    </Contexte.Provider>
  );
}

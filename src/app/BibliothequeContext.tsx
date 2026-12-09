// État global de l'app : dossier racine, arbre de la bibliothèque, synchro, thème.
// Un seul contexte suffit pour une app de cette taille (pas besoin de Redux / Zustand).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { lireBibliotheque } from "../db/bibliotheque";
import { ecrireParametre, lireParametre } from "../db/parametres";
import { toutReindexer } from "../db/texte";
import { construireArbre, type Chapitre, type Cours } from "../features/library/arbre";
import { filtrerArbre, idAOuvrir, lireMode, rapprocherVersionsMobiles, type ModeAffichage } from "../features/library/versions";
import { indexerEnAttente } from "../features/search/indexeur";
import { dossierMiniatures, effacerMiniatures, urlMiniature } from "../features/search/miniatures";
import { fileUnique } from "../shared/fileUnique";
import { demarrerSynchro } from "../features/sync/synchro";
import { relancerSiActif } from "../features/partage/partage";
import { ecouterTelephone, publierEtat } from "../features/partage/echangePc";
import { useTheme, type Theme } from "./theme";

export type EtatApp = "chargement" | "sans-dossier" | "introuvable" | "pret";

interface ValeurBibliotheque {
  etat: EtatApp;
  racine: string | null;
  /** Arbre affiché : fiches du mode choisi (PC, mobiles ou les deux). */
  arbre: Cours[];
  /** Arbre complet, toutes versions : pour retrouver une fiche ouverte depuis la recherche, quel que soit le mode. */
  arbreComplet: Cours[];
  /** Fiches affichées (Réglages). */
  modeAffichage: ModeAffichage;
  changerModeAffichage: (m: ModeAffichage) => void;
  /** Adresse du lecteur pour une fiche, dans la version du mode choisi. */
  lienChapitre: (c: Chapitre) => string;
  /** Avancement du calcul des empreintes ({0, 0} au repos). */
  scan: { fait: number; total: number };
  /** Avancement de l'indexation du texte ({0, 0} au repos). */
  indexation: { fait: number; total: number };
  /** Efface tout le texte indexé et les miniatures, puis relance l'indexation. */
  reindexer: () => Promise<void>;
  /** Adresse de la miniature d'un chapitre, ou null si elle n'existe pas encore. */
  miniature: (c: Chapitre) => string | null;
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
  const [arbreComplet, setArbreComplet] = useState<Cours[]>([]);
  const [modeAffichage, setModeAffichage] = useState<ModeAffichage>("les_deux");
  const arbre = useMemo(() => filtrerArbre(arbreComplet, modeAffichage), [arbreComplet, modeAffichage]);
  const [scan, setScan] = useState({ fait: 0, total: 0 });
  const [fichiersIllisibles, setFichiersIllisibles] = useState<string[]>([]);
  const [indexation, setIndexation] = useState({ fait: 0, total: 0 });
  const [dossier, setDossier] = useState<string | null>(null);
  const [theme, changerTheme] = useTheme();

  const recharger = useCallback(async () => {
    setArbreComplet(rapprocherVersionsMobiles(construireArbre(await lireBibliotheque())));
    // Le téléphone voit l'ordre et les notes à jour à sa prochaine synchro.
    publierEtat().catch(() => {});
  }, []);

  // Changements faits sur le téléphone (ordre, notes) : écrits en base, puis la bibliothèque est relue.
  useEffect(() => ecouterTelephone(() => void recharger()), [recharger]);

  useEffect(() => {
    void lireParametre("affichage_fiches").then((m) => setModeAffichage(lireMode(m)));
  }, []);
  const changerModeAffichage = useCallback((m: ModeAffichage) => {
    setModeAffichage(m);
    void ecrireParametre("affichage_fiches", m);
  }, []);
  // Sur l'ordinateur, « Les deux » ouvre la fiche PC.
  const lienChapitre = useCallback((c: Chapitre) => `/chapitre/${idAOuvrir(c, modeAffichage, "pc")}`, [modeAffichage]);

  // Démarrage : relire le dossier enregistré et afficher tout de suite ce qui est en base.
  useEffect(() => {
    lireParametre("racine").then((r) => {
      if (!r) return setEtat("sans-dossier");
      setRacine(r);
      void recharger();
    });
  }, [recharger]);

  // Dossier des miniatures : résolu une fois pour pouvoir construire les adresses sans attendre.
  useEffect(() => {
    void dossierMiniatures.then(setDossier);
  }, []);

  // Indexation : une seule à la fois ; relancée après chaque synchro (elle ne traite que les nouveaux PDF).
  const indexer = useMemo(
    () =>
      fileUnique(async () => {
        if (!racine) return;
        await indexerEnAttente(racine, (fait, total) => {
          setIndexation(fait >= total ? { fait: 0, total: 0 } : { fait, total });
          // Toutes les 10 PDF, on rafraîchit l'arbre : nombres de pages et miniatures apparaissent au fil de l'eau.
          if (fait % 10 === 0 || fait >= total) void recharger();
        });
      }),
    [racine, recharger],
  );

  const reindexer = useCallback(async () => {
    await toutReindexer();
    await effacerMiniatures();
    await recharger();
    await indexer();
  }, [indexer, recharger]);

  const miniature = useCallback(
    (c: Chapitre) => (dossier && c.indexeLe ? urlMiniature(dossier, c.empreinte, c.indexeLe) : null),
    [dossier],
  );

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
        void indexer();
      }
    })
      .then((stop) => {
        if (annule) return stop(); // le composant a changé de dossier entre-temps
        arreter = stop;
        setEtat("pret");
        // Partage Wi-Fi avec le téléphone : relancé s'il était actif (un échec n'empêche pas d'utiliser l'app).
        relancerSiActif(racine).catch(() => {});
      })
      .catch(() => setEtat("introuvable"));
    return () => {
      annule = true;
      arreter?.();
    };
  }, [racine, recharger, indexer]);

  const choisirDossier = useCallback(async () => {
    const choix = await open({ directory: true, title: "Choisis ton dossier de cours" });
    if (typeof choix !== "string") return; // l'utilisateur a annulé
    await ecrireParametre("racine", choix);
    setEtat("chargement");
    setRacine(choix);
  }, []);

  return (
    <Contexte.Provider
      value={{
        etat, racine, arbre, arbreComplet, modeAffichage, changerModeAffichage, lienChapitre, scan, indexation, reindexer, miniature,
        fichiersIllisibles, recharger, choisirDossier, theme, changerTheme,
      }}
    >
      {children}
    </Contexte.Provider>
  );
}

// Squelette des écrans : barre latérale (arbre) + zone principale.
// Chaque page affiche sa propre <BarreHaut> avec son fil d'Ariane.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { ArbreLateral } from "../features/library/ArbreLateral";
import { OUVRIR_RECHERCHE } from "../features/search/Palette";
import { Icone } from "../shared/ui";
import { useBibliotheque } from "./BibliothequeContext";
import styles from "./Layout.module.css";

// Sous 900 px, la barre latérale devient un tiroir qui passe par-dessus le contenu.
const PETIT_ECRAN = window.matchMedia("(max-width: 900px)");

const BarreLaterale = createContext<{ ouverte: boolean; basculer: () => void }>({ ouverte: true, basculer: () => {} });

export function Layout() {
  const [ouverte, setOuverte] = useState(!PETIT_ECRAN.matches);
  const [petit, setPetit] = useState(PETIT_ECRAN.matches);
  const { pathname } = useLocation();

  // Suivre le passage petit ↔ grand écran (redimensionnement de la fenêtre).
  useEffect(() => {
    const suivre = () => {
      setPetit(PETIT_ECRAN.matches);
      setOuverte(!PETIT_ECRAN.matches);
    };
    PETIT_ECRAN.addEventListener("change", suivre);
    return () => PETIT_ECRAN.removeEventListener("change", suivre);
  }, []);

  // En petit écran, le tiroir se ferme quand on change de page.
  useEffect(() => {
    if (petit) setOuverte(false);
  }, [pathname, petit]);

  // Échap ferme le tiroir.
  useEffect(() => {
    if (!(petit && ouverte)) return;
    const fermer = (e: KeyboardEvent) => e.key === "Escape" && setOuverte(false);
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [petit, ouverte]);

  return (
    <BarreLaterale.Provider value={{ ouverte, basculer: () => setOuverte((o) => !o) }}>
      <div className={styles.app}>
        {ouverte && (
          <>
            {petit && <div className={styles.voile} onClick={() => setOuverte(false)} aria-hidden="true" />}
            <aside className={`${styles.laterale} ${petit ? styles.tiroir : ""}`}>
              <Link to="/" className={`mk ${styles.logo}`} style={{ background: "var(--rose)" }}>
                Révisions
              </Link>
              <ArbreLateral />
            </aside>
          </>
        )}
        <div className={styles.contenu}>
          <div key={pathname} className={`apparition ${styles.page}`}>
            <Outlet />
          </div>
        </div>
      </div>
    </BarreLaterale.Provider>
  );
}

export interface Miette {
  libelle: string;
  /** Lien ; absent pour la page courante (dernière miette). */
  vers?: string;
}

/** Barre du haut : bouton de la barre latérale, fil d'Ariane, actions à droite. */
export function BarreHaut({ fil, children }: { fil: Miette[]; children?: ReactNode }) {
  const { ouverte, basculer } = useContext(BarreLaterale);
  const { scan, indexation } = useBibliotheque();
  // Une seule barre à la fois : d'abord l'analyse des fichiers, puis l'indexation du texte.
  const tache = scan.total > 0 ? { ...scan, libelle: "Analyse des fichiers" } : indexation.total > 0 ? { ...indexation, libelle: "Indexation du texte" } : null;
  return (
    <header className={styles.barreHaut}>
      <button
        type="button"
        className="btn btn-icone btn-fantome"
        onClick={basculer}
        aria-label={ouverte ? "Replier la barre latérale" : "Ouvrir la barre latérale"}
        aria-expanded={ouverte}
      >
        <Icone nom="panneau" taille={20} />
      </button>
      <nav aria-label="Fil d'Ariane" className={styles.fil}>
        <ol>
          {fil.map((m, i) => (
            <li key={i}>
              {i > 0 && <span aria-hidden="true">›</span>}
              {m.vers ? (
                <Link to={m.vers} className="gris">
                  {m.libelle}
                </Link>
              ) : (
                <span aria-current="page">{m.libelle}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className={styles.espace} />
      {tache && (
        <div role="status" className={`gris ${styles.statut}`}>
          {tache.libelle} : {tache.fait} sur {tache.total}
          <span className="piste" style={{ width: 90, height: 6 }}>
            <span style={{ width: `${(tache.fait * 100) / tache.total}%` }} />
          </span>
        </div>
      )}
      <button
        type="button"
        className={`btn ${styles.boutonRecherche}`}
        onClick={() => window.dispatchEvent(new Event(OUVRIR_RECHERCHE))}
      >
        <Icone nom="loupe" />
        <span className={styles.texteRecherche}>Rechercher dans mes cours</span>
        <span className="kbd">Ctrl K</span>
      </button>
      {children}
    </header>
  );
}

// Écran d'un cours : en-tête avec progression, puis un bloc dépliable par sous-module.
import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router";
import { BarreHaut } from "../../app/Layout";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { definirFavori } from "../../db/progression";
import { ChipStatut, Icone, Miniature, Piste, Surligne } from "../../shared/ui";
import type { Chapitre } from "./arbre";
import { ouvrirImport } from "../importer/Import";
import styles from "./PageCours.module.css";

export function PageCours() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { arbre, recharger, miniature } = useBibliotheque();
  const cours = arbre.find((c) => c.id === Number(id));

  // Lien depuis l'arbre « #sm-12 » : on fait défiler jusqu'au sous-module.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, cours]);

  if (!cours) {
    return (
      <>
        <BarreHaut fil={[{ libelle: "Accueil", vers: "/" }]} />
        <main className={styles.page}>
          <p>
            Ce cours n'existe plus (dossier renommé ou supprimé). <Link to="/">Retour à l'accueil</Link>
          </p>
        </main>
      </>
    );
  }

  async function basculerFavori(c: Chapitre) {
    await definirFavori(c.empreinte, !c.favori);
    await recharger();
  }

  const { lus, total, pourcentage } = cours.progression;
  return (
    <>
      <BarreHaut fil={[{ libelle: "Accueil", vers: "/" }, { libelle: cours.libelle }]}>
        {!cours.nonClasse && (
          <button type="button" className="btn btn-encre" onClick={() => ouvrirImport(cours.id)}>
            <Icone nom="importer" /> Importer dans {cours.libelle}
          </button>
        )}
      </BarreHaut>
      <main className={styles.page}>
        <section className={styles.entete}>
          <div className={styles.enteteTitre}>
            <h1 className={styles.titre}>
              <Surligne couleur={cours.couleur}>{cours.libelle}</Surligne>
            </h1>
            <p className="gris">
              {cours.sousModules.length} sous-module{cours.sousModules.length > 1 ? "s" : ""}, {total} chapitre
              {total > 1 ? "s" : ""}. Tu en as lu {lus}.
            </p>
          </div>
          <div className={styles.enteteProgression}>
            <div className={styles.entre}>
              <strong>Progression du cours</strong>
              <strong>{pourcentage} %</strong>
            </div>
            <Piste pourcentage={pourcentage} libelle={`Progression du cours ${cours.libelle}`} hauteur={14} />
          </div>
        </section>

        <div className={styles.sousModules}>
          {cours.sousModules.map((sm) => (
            // <details> : dépliable nativement, au clavier compris (Entrée / Espace sur le titre).
            <details key={sm.id} id={`sm-${sm.id}`} open className={`carte ${styles.sousModule}`}>
              <summary className={styles.resume}>
                <span className={styles.chevron}>
                  <Icone nom="chevronDroite" />
                </span>
                <h2 className={styles.titreSm}>
                  {sm.libelle}
                  {sm.nonClasse && <span className="gris"> (PDF à ranger dans un dossier)</span>}
                </h2>
                <span className="gris">
                  {sm.chapitres.length} chapitre{sm.chapitres.length > 1 ? "s" : ""}
                </span>
                <span className={styles.mini}>
                  <Piste pourcentage={sm.progression.pourcentage} libelle={`Progression ${sm.libelle}`} hauteur={8} />
                </span>
                <strong className={styles.pourcent}>{sm.progression.pourcentage} %</strong>
              </summary>
              <ul className={styles.chapitres}>
                {sm.chapitres.map((c) => (
                  <li key={c.id} className={styles.ligne}>
                    <Miniature largeur={38} src={miniature(c)} />
                    <Link to={`/chapitre/${c.id}`} className={styles.lienChapitre}>
                      <strong>{c.titre}</strong>
                      <span className="gris">{infoChapitre(c)}</span>
                    </Link>
                    <ChipStatut statut={c.statut} />
                    <button
                      type="button"
                      className="btn btn-icone btn-fantome"
                      aria-pressed={c.favori}
                      aria-label={`Favori : ${c.titre}`}
                      style={{ color: c.favori ? "var(--etoile)" : "var(--gris)" }}
                      onClick={() => basculerFavori(c)}
                    >
                      <Icone nom="etoile" taille={20} plein={c.favori} />
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </main>
    </>
  );
}

/** « 18 pages, arrêté page 3 » (le nombre de pages est connu une fois le PDF indexé). */
function infoChapitre(c: Chapitre): string {
  const pages = c.nbPages ? `${c.nbPages} pages` : "";
  const arret = c.dernierePage > 1 && c.statut !== "lu" ? `arrêté page ${c.dernierePage}` : "";
  return [pages, arret].filter(Boolean).join(", ");
}

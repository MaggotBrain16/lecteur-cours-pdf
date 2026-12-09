// Réglages : dossier des cours, téléphone, mises à jour, recherche dans le texte (ré-indexer), apparence.
import { useEffect, useState } from "react";
import { BarreHaut } from "../../app/Layout";
import { useBibliotheque } from "../../app/BibliothequeContext";
import type { Theme } from "../../app/theme";
import { definirCouleurCours } from "../../db/cours";
import { compterIndexation } from "../../db/texte";
import { COULEURS_COURS } from "../../shared/couleurs";
import { Icone, Piste } from "../../shared/ui";
import { tousLesChapitres } from "../library/arbre";
import { MODES_AFFICHAGE } from "../library/versions";
import { SectionTelephone } from "../partage/SectionTelephone";
import { SectionMisesAJour } from "./SectionMisesAJour";
import styles from "./Reglages.module.css";

const THEMES: { valeur: Theme; libelle: string }[] = [
  { valeur: "clair", libelle: "Clair" },
  { valeur: "sombre", libelle: "Sombre" },
  { valeur: "systeme", libelle: "Comme Windows" },
];

export function Reglages() {
  const { racine, arbre, choisirDossier, theme, changerTheme, recharger, indexation, reindexer, modeAffichage, changerModeAffichage } =
    useBibliotheque();
  const nbPdf = tousLesChapitres(arbre).length;
  const [compte, setCompte] = useState({ indexes: 0, total: 0 });

  // Recompter à l'ouverture et à chaque avancée de l'indexation.
  useEffect(() => {
    void compterIndexation().then(setCompte);
  }, [indexation.fait, arbre]);
  const enCours = indexation.total > 0;

  async function changerCouleur(coursId: number, hex: string) {
    await definirCouleurCours(coursId, hex);
    await recharger();
  }

  return (
    <>
      <BarreHaut fil={[{ libelle: "Accueil", vers: "/" }, { libelle: "Réglages" }]} />
      <main className={styles.page}>
        <h1 className={styles.titre}>Réglages</h1>

        <section className={`carte ${styles.bloc}`} aria-labelledby="r-dossier">
          <div>
            <h2 id="r-dossier">Dossier des cours</h2>
            <p className="gris">
              L'app lit ce dossier et se met à jour dès que tu y ajoutes, renommes ou supprimes un fichier. Elle ne
              modifie jamais tes PDF.
            </p>
          </div>
          <div className={styles.dossier}>
            <Icone nom="dossier" taille={22} />
            <div className={styles.dossierTexte}>
              <strong>{racine}</strong>
              <span className="gris">Surveillance active, {nbPdf} PDF trouvés</span>
            </div>
            <button type="button" className="btn" onClick={choisirDossier}>
              Changer de dossier
            </button>
          </div>
        </section>

        <section className={`carte ${styles.bloc}`} aria-labelledby="r-fiches">
          <div>
            <h2 id="r-fiches">Fiches affichées</h2>
            <p className="gris">
              Les fiches mobiles sont rangées dans le dossier « mobile » de ton dossier de cours, avec la même
              organisation. Une fiche et sa version mobile n'occupent qu'une ligne : statut et favori sont partagés.
            </p>
          </div>
          <div className={styles.segmentsFiches} role="radiogroup" aria-label="Fiches affichées">
            {MODES_AFFICHAGE.map((m) => (
              <label key={m.valeur} className={styles.choixFiches}>
                <input
                  type="radio"
                  name="affichage-fiches"
                  value={m.valeur}
                  checked={modeAffichage === m.valeur}
                  onChange={() => changerModeAffichage(m.valeur)}
                />
                {m.libelle}
              </label>
            ))}
          </div>
        </section>

        <SectionTelephone />

        <SectionMisesAJour />

        <section className={`carte ${styles.bloc}`} aria-labelledby="r-index">
          <div>
            <h2 id="r-index">Recherche dans le texte</h2>
            <p className="gris">
              Le texte de chaque PDF est lu une fois pour que Ctrl K le retrouve. Ré-indexe si des résultats semblent
              manquer : ta progression et tes favoris ne changent pas.
            </p>
          </div>
          <div className={styles.dossier}>
            <div className={styles.dossierTexte}>
              <strong>
                {compte.indexes} PDF sur {compte.total} indexés{enCours ? " (en cours…)" : ""}
              </strong>
              <Piste
                pourcentage={compte.total ? Math.round((compte.indexes * 100) / compte.total) : 0}
                libelle="Indexation du texte"
              />
            </div>
            <button type="button" className="btn" onClick={reindexer} disabled={enCours}>
              <Icone nom="revoir" /> Tout ré-indexer
            </button>
          </div>
        </section>

        <section className={`carte ${styles.bloc}`} aria-labelledby="r-apparence">
          <h2 id="r-apparence">Apparence</h2>
          <fieldset className={styles.groupe}>
            <legend>Thème</legend>
            <div className={styles.themes}>
              {THEMES.map((t) => (
                <label key={t.valeur} className={styles.option}>
                  <span className={styles.apercu} data-apercu={t.valeur} aria-hidden="true" />
                  <span className={styles.radio}>
                    <input
                      type="radio"
                      name="theme"
                      value={t.valeur}
                      checked={theme === t.valeur}
                      onChange={() => changerTheme(t.valeur)}
                    />
                    {t.libelle}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {arbre.some((c) => !c.nonClasse) && (
            <div className={styles.separe}>
            <fieldset className={styles.groupe}>
              <legend>Couleur des cours</legend>
              {arbre
                .filter((c) => !c.nonClasse)
                .map((cours) => (
                  <div key={cours.id} className={styles.ligneCouleur}>
                    <span className={styles.nomCours}>{cours.libelle}</span>
                    <div role="radiogroup" aria-label={`Couleur de ${cours.libelle}`} className={styles.nuancier}>
                      {COULEURS_COURS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          role="radio"
                          aria-checked={cours.couleur === c.hex}
                          aria-label={c.nom}
                          className={styles.pastille}
                          style={{ background: c.hex }}
                          onClick={() => changerCouleur(cours.id, c.hex)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
            </fieldset>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

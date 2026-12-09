// Accueil : reprise de lecture en tête, puis les cours, puis les favoris.
import { Link } from "react-router";
import { BarreHaut } from "../../app/Layout";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { Icone, Miniature, Piste, Surligne } from "../../shared/ui";
import { ListeChapitres } from "./ListeChapitres";
import { ouvrirImport } from "../importer/Import";
import { definirOrdre } from "../../db/cours";
import { ListeTriable, Poignee } from "../../shared/Triable";
import { chapitresRecents, cheminLisible, tousLesChapitres, type Chapitre, type Cours } from "./arbre";
import styles from "./Accueil.module.css";
import { useEtatVersLecteur } from "../reader/origine";

export function Accueil() {
  const { arbre, racine, miniature, recharger, lienChapitre } = useBibliotheque();
  const etat = useEtatVersLecteur();
  const chapitres = tousLesChapitres(arbre);
  const [enCours, ...autresRecents] = chapitresRecents(arbre, 3);
  const aRevoir = chapitres.filter((c) => c.statut === "a_revoir").length;
  const favoris = chapitres.filter((c) => c.favori);
  // PDF hors sous-module : dans le cours « Non classé » ou dans un sous-module « Non classé ».
  const nonClasses = arbre.flatMap((c) => c.sousModules).filter((s) => s.nonClasse);
  const nbNonClasses = nonClasses.reduce((n, s) => n + s.chapitres.length, 0);

  return (
    <>
      <BarreHaut fil={[{ libelle: "Accueil" }]}>
        <button type="button" className="btn btn-encre" onClick={() => ouvrirImport()}>
          <Icone nom="importer" /> Importer des PDF
        </button>
      </BarreHaut>
      <main className={styles.page}>
        <section aria-labelledby="t-bonjour" className={styles.section}>
          <div>
            <h1 id="t-bonjour" className={styles.bonjour}>
              {enCours ? "Bonjour ! On reprend ?" : "Bonjour ! Par quoi on commence ?"}
            </h1>
            <p className={`gris ${styles.sousTitre}`}>
              {aRevoir > 0
                ? `${aRevoir} chapitre${aRevoir > 1 ? "s" : ""} t'attend${aRevoir > 1 ? "ent" : ""} dans « À revoir ».`
                : "Rien à revoir pour l'instant."}
            </p>
          </div>

          {enCours && (
            <CarteReprise chapitre={enCours} chemin={cheminLisible(arbre, enCours)} couleur={couleurDe(enCours)} image={miniature(enCours)} />
          )}

          {autresRecents.length > 0 && (
            <div className={styles.recents}>
              {autresRecents.map((c) => (
                <Link viewTransition key={c.id} to={lienChapitre(c)} state={etat} className={styles.recent}>
                  <Miniature largeur={40} src={miniature(c)} />
                  <span className={styles.recentTexte}>
                    <strong>{c.titre}</strong>
                    <span className={`gris ${styles.coupe}`}>{cheminLisible(arbre, c)}</span>
                  </span>
                  <span className="gris" style={{ whiteSpace: "nowrap" }}>p. {c.dernierePage}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {nbNonClasses > 0 && (
          <div role="note" className={styles.bandeau}>
            <Icone nom="alerte" />
            <span>
              <strong>
                {nbNonClasses} PDF {nbNonClasses > 1 ? "ne sont" : "n'est"} pas dans un sous-module.
              </strong>{" "}
              Ils sont rangés dans « Non classé » en attendant que tu les déplaces dans un dossier.
            </span>
          </div>
        )}

        <section aria-labelledby="t-cours" className={styles.section}>
          <h2 id="t-cours" className={styles.h2}>
            Mes cours
          </h2>
          {arbre.length === 0 ? (
            <p className="gris">
              Aucun PDF trouvé dans <strong>{racine}</strong>. Ajoute des PDF dans ce dossier : ils apparaîtront ici tout seuls.
            </p>
          ) : (
            <div className={styles.grille}>
              <ListeTriable
                grille
                ids={arbre.filter((c) => !c.nonClasse).map((c) => c.id)}
                nom={(id) => arbre.find((c) => c.id === id)?.libelle ?? ""}
                onReordonner={async (ids) => {
                  await definirOrdre("cours", ids);
                  await recharger();
                }}
                rendu={(id) => <CarteCours cours={arbre.find((c) => c.id === id)!} />}
              />
              {arbre
                .filter((c) => c.nonClasse)
                .map((c) => (
                  <CarteCours key={c.id} cours={c} />
                ))}
            </div>
          )}
        </section>

        {favoris.length > 0 && (
          <section aria-labelledby="t-favoris" className={styles.section}>
            <h2 id="t-favoris" className={styles.h2}>
              Favoris
            </h2>
            <ListeChapitres chapitres={favoris} />
          </section>
        )}
      </main>
    </>
  );

  function couleurDe(c: Chapitre) {
    return arbre.find((co) => co.id === c.coursId)?.couleur ?? "var(--creux)";
  }
}

/** Carte d'un cours : nom surligné de sa couleur, compte, progression. */
function CarteCours({ cours }: { cours: Cours }) {
  const { total, pourcentage } = cours.progression;
  const nbSm = cours.sousModules.length;
  return (
    <article className={`carte ${styles.carteCours}`}>
      <div className={styles.enteteCarte}>
        <h3 className={styles.nomCours}>
          <Link viewTransition to={`/cours/${cours.id}`}>
            <Surligne couleur={cours.couleur}>{cours.libelle}</Surligne>
          </Link>
        </h3>
        {/* « Non classé » reste toujours à la fin : pas de poignée. */}
        {!cours.nonClasse && <Poignee libelle={cours.libelle} />}
      </div>
      <span className="gris">
        {cours.nonClasse ? "" : `${nbSm} sous-module${nbSm > 1 ? "s" : ""}, `}
        {total} chapitre{total > 1 ? "s" : ""}
      </span>
      <div className={styles.ligneProgression}>
        <Piste pourcentage={pourcentage} libelle={`Progression ${cours.libelle}`} />
        <strong>{pourcentage} %</strong>
      </div>
    </article>
  );
}

/** Grande carte « Continuer là où tu t'es arrêté ». */
function CarteReprise({ chapitre, chemin, couleur, image }: { chapitre: Chapitre; chemin: string; couleur: string; image: string | null }) {
  const etat = useEtatVersLecteur();
  const { lienChapitre } = useBibliotheque();
  const pourcentage = chapitre.nbPages ? Math.round((chapitre.dernierePage * 100) / chapitre.nbPages) : 0;
  return (
    <Link viewTransition to={lienChapitre(chapitre)} state={etat} className={`carte ${styles.reprise}`}>
      <span className={styles.repriseVisuel} style={{ background: couleur }}>
        <span style={{ transform: "rotate(-3deg)", display: "flex" }}>
          <Miniature largeur={100} src={image} />
        </span>
      </span>
      <span className={styles.repriseTexte}>
        <span className="gris">Continuer là où tu t'es arrêté</span>
        <h2 className={styles.repriseTitre}>{chapitre.titre}</h2>
        <span className="gris">{chemin}</span>
        <span className={styles.ligneProgression} style={{ maxWidth: 420 }}>
          {chapitre.nbPages && <Piste pourcentage={pourcentage} libelle="Avancement dans le chapitre" />}
          <strong>
            Page {chapitre.dernierePage}
            {chapitre.nbPages ? ` sur ${chapitre.nbPages}` : ""}
          </strong>
        </span>
      </span>
      <span className="btn btn-rose" style={{ height: 48, padding: "0 22px", fontSize: 16 }}>
        Reprendre la lecture
      </span>
    </Link>
  );
}

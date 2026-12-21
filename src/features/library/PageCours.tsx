// Écran d'un cours : en-tête avec progression, puis un bloc dépliable par sous-module.
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { BarreHaut } from "../../app/Layout";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { definirFavori } from "../../db/progression";
import { ChipStatut, Icone, Miniature, Piste, Surligne } from "../../shared/ui";
import { definirOrdre, oublierOrdre } from "../../db/cours";
import { ListeTriable, Poignee } from "../../shared/Triable";
import type { Chapitre, Cours, SousModule } from "./arbre";
import { ouvrirImport } from "../importer/Import";
import styles from "./PageCours.module.css";
import { useEtatVersLecteur } from "../reader/origine";
import { RangerFiche } from "./RangerFiche";

export function PageCours() {
  const { id } = useParams();
  const { hash } = useLocation();
  const { arbre, recharger } = useBibliotheque();
  const cours = arbre.find((c) => c.id === Number(id));
  const [aRanger, setARanger] = useState<Chapitre | null>(null);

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
            Ce cours n'existe plus (dossier renommé ou supprimé). <Link viewTransition to="/">Retour à l'accueil</Link>
          </p>
        </main>
      </>
    );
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
            <OrdreDuCours key={cours.id} cours={cours} />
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
          <ListeTriable
            ids={cours.sousModules.filter((s) => !s.nonClasse).map((s) => s.id)}
            nom={(id) => cours.sousModules.find((s) => s.id === id)?.libelle ?? ""}
            onReordonner={async (ids) => {
              await definirOrdre("sous_module", ids);
              await recharger();
            }}
            rendu={(id) => (
              <Section sm={cours.sousModules.find((s) => s.id === id)!} ouvert={hash === `#sm-${id}`} onRanger={setARanger} />
            )}
          />
          {/* « Non classé » : toujours en dernier, non déplaçable. */}
          {cours.sousModules
            .filter((s) => s.nonClasse)
            .map((sm) => (
              <Section key={sm.id} sm={sm} ouvert={hash === `#sm-${sm.id}`} onRanger={setARanger} />
            ))}
        </div>
      </main>
      <RangerFiche fiche={aRanger} onFermer={() => setARanger(null)} />
    </>
  );
}

/**
 * Bouton affiché quand des fiches ont été déplacées à la main : elles reprennent l'ordre du cours.
 * « Annuler » remet l'ordre manuel tel qu'il était.
 */
function OrdreDuCours({ cours }: { cours: Cours }) {
  const { recharger } = useBibliotheque();
  const [avant, setAvant] = useState<number[][] | null>(null);
  const deplaces = cours.sousModules.filter((s) => s.chapitres.some((c) => c.ordre !== null));

  async function remettre() {
    setAvant(deplaces.map((s) => s.chapitres.filter((c) => c.ordre !== null).map((c) => c.id)));
    await oublierOrdre(deplaces.flatMap((s) => s.chapitres.map((c) => c.id)));
    await recharger();
  }
  async function annuler() {
    for (const ids of avant ?? []) await definirOrdre("chapitre", ids);
    setAvant(null);
    await recharger();
  }

  if (deplaces.length > 0) {
    return (
      <button type="button" className={`btn ${styles.ordre}`} onClick={remettre}>
        <Icone nom="revoir" /> Remettre dans l'ordre du cours
      </button>
    );
  }
  if (!avant) return null;
  return (
    <p role="status" className={styles.ordre}>
      Fiches remises dans l'ordre du cours.{" "}
      <button type="button" className="btn" onClick={annuler}>Annuler</button>
    </p>
  );
}

/** Un sous-module dépliable et ses chapitres (réordonnables). */
/**
 * `ouvert` : vrai quand on arrive par un lien vers ce sous-module. Sinon la section est repliée ;
 * l'utilisateur la déplie / replie ensuite librement (React ne modifie l'attribut que si `ouvert` change).
 */
function Section({ sm, ouvert, onRanger }: { sm: SousModule; ouvert: boolean; onRanger: (c: Chapitre) => void }) {
  const { recharger } = useBibliotheque();
  return (
    // <details> : dépliable nativement, au clavier compris (Entrée / Espace sur le titre).
    <details id={`sm-${sm.id}`} open={ouvert} className={`carte ${styles.sousModule}`}>
      <summary className={styles.resume}>
        {!sm.nonClasse && <Poignee libelle={sm.libelle} />}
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
      <div className={styles.chapitres}>
        <ListeTriable
          ids={sm.chapitres.map((c) => c.id)}
          nom={(id) => sm.chapitres.find((c) => c.id === id)?.titre ?? ""}
          onReordonner={async (ids) => {
            await definirOrdre("chapitre", ids);
            await recharger();
          }}
          rendu={(id) => <LigneChapitre c={sm.chapitres.find((c) => c.id === id)!} onRanger={onRanger} />}
        />
      </div>
    </details>
  );
}

function LigneChapitre({ c, onRanger }: { c: Chapitre; onRanger: (c: Chapitre) => void }) {
  const etat = useEtatVersLecteur();
  const { recharger, miniature, lienChapitre } = useBibliotheque();
  async function basculerFavori() {
    await definirFavori(c.empreinte, !c.favori);
    await recharger();
  }
  return (
    <div className={styles.ligne}>
      <Poignee libelle={c.titre} />
      <Miniature largeur={38} src={miniature(c)} />
      <Link viewTransition to={lienChapitre(c)} state={etat} className={styles.lienChapitre}>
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
        onClick={basculerFavori}
      >
        <Icone nom="etoile" taille={20} plein={c.favori} />
      </button>
      <button
        type="button"
        className="btn btn-icone btn-fantome"
        aria-label={`Ranger ailleurs : ${c.titre}`}
        title="Ranger dans un autre dossier"
        style={{ color: "var(--gris)" }}
        onClick={() => onRanger(c)}
      >
        <Icone nom="dossier" taille={20} />
      </button>
    </div>
  );
}

/** « 18 pages, arrêté page 3 » (le nombre de pages est connu une fois le PDF indexé). */
function infoChapitre(c: Chapitre): string {
  const pages = c.nbPages ? `${c.nbPages} pages` : "";
  const arret = c.dernierePage > 1 && c.statut !== "lu" ? `arrêté page ${c.dernierePage}` : "";
  return [pages, arret].filter(Boolean).join(", ");
}

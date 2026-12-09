// Liste de chapitres « à plat » avec leur chemin : utilisée pour les Favoris et « À revoir ».
import { Link, useParams } from "react-router";
import { BarreHaut } from "../../app/Layout";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { ChipStatut, Icone } from "../../shared/ui";
import { cheminLisible, tousLesChapitres, type Chapitre } from "./arbre";
import styles from "./Accueil.module.css";
import { useEtatVersLecteur } from "../reader/origine";

export function ListeChapitres({ chapitres }: { chapitres: Chapitre[] }) {
  const { arbre, lienChapitre } = useBibliotheque();
  const etat = useEtatVersLecteur();
  return (
    <ul className={`carte ${styles.liste}`}>
      {chapitres.map((c) => (
        <li key={c.id}>
          <Link viewTransition to={lienChapitre(c)} state={etat} className={styles.ligneListe}>
            {c.favori && (
              <span style={{ color: "var(--etoile)", display: "flex" }}>
                <Icone nom="etoile" plein />
              </span>
            )}
            <strong>{c.titre}</strong>
            <span className={`gris ${styles.cheminListe}`}>{cheminLisible(arbre, c)}</span>
            <ChipStatut statut={c.statut} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const PAGES = {
  favoris: { titre: "Favoris", vide: "Aucun favori. Clique sur l'étoile d'un chapitre pour le retrouver ici." },
  "a-revoir": { titre: "À revoir", vide: "Rien à revoir. Marque un chapitre « À revoir » depuis le lecteur." },
} as const;

/** Page /liste/favoris ou /liste/a-revoir. */
export function PageListe() {
  const { type } = useParams();
  const { arbre } = useBibliotheque();
  const page = PAGES[type as keyof typeof PAGES] ?? PAGES.favoris;
  const chapitres = tousLesChapitres(arbre).filter((c) => (type === "a-revoir" ? c.statut === "a_revoir" : c.favori));
  return (
    <>
      <BarreHaut fil={[{ libelle: "Accueil", vers: "/" }, { libelle: page.titre }]} />
      <main className={styles.page}>
        <h1 className={styles.bonjour}>{page.titre}</h1>
        {chapitres.length ? <ListeChapitres chapitres={chapitres} /> : <p className="gris">{page.vide}</p>}
      </main>
    </>
  );
}

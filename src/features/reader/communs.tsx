// Éléments communs aux deux vues du lecteur (PDF et image) :
// en-tête (fil d'Ariane, statut, favori) et boutons chapitre précédent / suivant.
import { Link, useNavigate } from "react-router";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { definirFavori, definirStatut } from "../../db/progression";
import { Icone } from "../../shared/ui";
import { LIBELLES_STATUT, type Chapitre, type situerChapitre } from "../library/arbre";
import styles from "./Lecteur.module.css";

export type Position = NonNullable<ReturnType<typeof situerChapitre>>;

/** Extensions d'images lues par l'app (même liste que EXTENSIONS dans src-tauri/src/scan.rs). */
export const EXTENSIONS_IMAGES = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];

/** Vrai si le chapitre est une image plutôt qu'un PDF (décidé par l'extension du fichier). */
export function estImage(cheminRelatif: string): boolean {
  const extension = cheminRelatif.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSIONS_IMAGES.includes(extension);
}

/** En-tête du lecteur : retour au cours, fil d'Ariane, titre, statut et favori. */
export function EnteteLecteur({ position }: { position: Position }) {
  const { cours, sousModule, chapitre } = position;
  const { recharger } = useBibliotheque();

  async function changerStatut(statut: Chapitre["statut"]) {
    await definirStatut(chapitre.empreinte, statut);
    await recharger();
  }

  async function basculerFavori() {
    await definirFavori(chapitre.empreinte, !chapitre.favori);
    await recharger();
  }

  return (
    <header className={styles.entete}>
      <Link viewTransition to={`/cours/${cours.id}`} className="btn btn-icone btn-fantome" aria-label={`Retour au cours ${cours.libelle}`}>
        <Icone nom="chevronGauche" taille={20} />
      </Link>
      <div className={styles.titres}>
        <nav aria-label="Fil d'Ariane" className={`gris ${styles.fil}`}>
          <Link viewTransition to={`/cours/${cours.id}`}>
            <span className={styles.pastille} style={{ background: cours.couleur }} />
            {cours.libelle}
          </Link>{" "}
          › <Link viewTransition to={`/cours/${cours.id}#sm-${sousModule.id}`}>{sousModule.libelle}</Link>
        </nav>
        <h1 className={styles.titre}>{chapitre.titre}</h1>
      </div>
      <div className={styles.segments} role="radiogroup" aria-label="Statut du chapitre">
        {(["non_lu", "lu", "a_revoir"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={chapitre.statut === s}
            className={chapitre.statut === s ? styles[`actif_${s}`] : undefined}
            onClick={() => changerStatut(s)}
          >
            {s === "lu" && chapitre.statut === "lu" && <Icone nom="coche" taille={16} />}
            {LIBELLES_STATUT[s]}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-icone"
        aria-pressed={chapitre.favori}
        aria-label={chapitre.favori ? "Retirer des favoris" : "Ajouter aux favoris"}
        style={{ color: chapitre.favori ? "var(--etoile)" : undefined }}
        onClick={basculerFavori}
      >
        <Icone nom="etoile" taille={20} plein={chapitre.favori} />
      </button>
    </header>
  );
}

/** Bouton « chapitre précédent » ou « chapitre suivant » du sous-module (désactivé aux extrémités). */
export function BoutonVoisin({ voisin, sens }: { voisin: Chapitre | null; sens: "precedent" | "suivant" }) {
  const navigate = useNavigate();
  const precedent = sens === "precedent";
  const libelle = voisin?.titre ?? (precedent ? "Premier chapitre" : "Dernier chapitre");
  return (
    <button
      type="button"
      className="btn btn-fantome"
      disabled={!voisin}
      onClick={() => voisin && navigate(`/chapitre/${voisin.id}`, { viewTransition: true })}
      title={voisin ? `Chapitre ${precedent ? "précédent" : "suivant"} : ${voisin.titre}` : `${libelle} du sous-module`}
    >
      {precedent && <Icone nom="chevronGauche" />}
      <span className={styles.nomVoisin}>{libelle}</span>
      {!precedent && <Icone nom="chevronDroite" />}
    </button>
  );
}

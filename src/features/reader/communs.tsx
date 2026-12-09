// Éléments communs aux deux vues du lecteur (PDF et image) :
// en-tête (fil d'Ariane, statut, favori) et boutons chapitre précédent / suivant.
import { Link, useLocation, useNavigate } from "react-router";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { definirFavori, definirStatut } from "../../db/progression";
import { Icone } from "../../shared/ui";
import { BoutonNotes } from "./Notes";
import { idVoisin, LIBELLES_STATUT, type Chapitre, type situerChapitre } from "../library/arbre";
import { libelleOrigine, useEtatVersLecteur, useOrigine } from "./origine";
import type { PleinEcran } from "./pleinEcran";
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

  // Retour vers la page d'où l'on vient (« À revoir », Favoris…), sinon vers le cours du chapitre.
  const origine = useOrigine();
  const libelle = origine && libelleOrigine(origine);
  const retour = origine ?? `/cours/${cours.id}`;
  const texteRetour = libelle ? `Retour à ${libelle}` : `Retour au cours ${cours.libelle}`;

  return (
    <header className={styles.entete}>
      <Link viewTransition to={retour} className="btn btn-icone btn-fantome" aria-label={texteRetour} title={texteRetour}>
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
      <BoutonNotes empreinte={chapitre.empreinte} titre={chapitre.titre} />
      {chapitre.versionMobile && <ChoixVersion position={position} />}
    </header>
  );
}

/** Fiche qui existe en deux versions : bascule entre la fiche PC et la fiche mobile (même statut, même favori). */
function ChoixVersion({ position }: { position: Position }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { chapitre, enVersionMobile } = position;
  // replace : changer de version ne crée pas d'étape dans l'historique ; l'origine (bouton retour) est gardée.
  const ouvrir = (mobile: boolean) =>
    navigate(`/chapitre/${mobile ? chapitre.versionMobile!.id : chapitre.id}`, { replace: true, state });
  return (
    <div className={styles.segments} role="radiogroup" aria-label="Version de la fiche">
      {[false, true].map((mobile) => (
        <button
          key={String(mobile)}
          type="button"
          role="radio"
          aria-checked={enVersionMobile === mobile}
          className={enVersionMobile === mobile ? styles.actif_version : undefined}
          onClick={() => ouvrir(mobile)}
        >
          {mobile ? "Mobile" : "PC"}
        </button>
      ))}
    </div>
  );
}

/** Bouton « chapitre précédent » ou « chapitre suivant » du sous-module (désactivé aux extrémités). */
export function BoutonVoisin({ voisin, sens, enVersionMobile }: { voisin: Chapitre | null; sens: "precedent" | "suivant"; enVersionMobile: boolean }) {
  const navigate = useNavigate();
  const etat = useEtatVersLecteur();
  const precedent = sens === "precedent";
  const libelle = voisin?.titre ?? (precedent ? "Premier chapitre" : "Dernier chapitre");
  return (
    <button
      type="button"
      className="btn btn-fantome"
      disabled={!voisin}
      onClick={() => voisin && navigate(`/chapitre/${idVoisin(voisin, enVersionMobile)}`, { viewTransition: true, state: etat })}
      title={voisin ? `Chapitre ${precedent ? "précédent" : "suivant"} : ${voisin.titre}` : `${libelle} du sous-module`}
    >
      {precedent && <Icone nom="chevronGauche" />}
      <span className={styles.nomVoisin}>{libelle}</span>
      {!precedent && <Icone nom="chevronDroite" />}
    </button>
  );
}

/** Bouton de la barre d'outils : entrer dans le mode lecture plein écran, ou en sortir. */
export function BoutonPleinEcran({ pleinEcran }: { pleinEcran: PleinEcran }) {
  const texte = pleinEcran.actif ? "Quitter le plein écran (Échap)" : "Lecture plein écran (F11)";
  return (
    <button type="button" className="btn btn-icone btn-fantome" aria-pressed={pleinEcran.actif} aria-label={texte} title={texte} onClick={pleinEcran.basculer}>
      <Icone nom={pleinEcran.actif ? "quitterPleinEcran" : "pleinEcran"} />
    </button>
  );
}

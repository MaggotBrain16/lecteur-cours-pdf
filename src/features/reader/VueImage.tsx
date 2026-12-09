// Vue d'un chapitre image (PNG, JPEG, WebP, GIF, BMP) : zoom, défilement, statut, favori, chapitres voisins.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { join } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { idVoisin } from "../library/arbre";
import { noterOuverture } from "../../db/progression";
import { Icone } from "../../shared/ui";
import { BoutonPleinEcran, BoutonVoisin, EnteteLecteur, type Position } from "./communs";
import type { PleinEcran } from "./pleinEcran";
import { useEtatVersLecteur } from "./origine";
import styles from "./Lecteur.module.css";

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
};
const PAS_ZOOM = 1.1; // chaque clic sur + / − multiplie / divise le zoom par 1,1
const ZOOM_MIN = 0.1;
const ZOOM_MAX = 8;

export function VueImage({ position, racine, pleinEcran }: { position: Position; racine: string; pleinEcran: PleinEcran }) {
  const { chapitre, fichier, precedent, suivant, enVersionMobile } = position;
  const { recharger } = useBibliotheque();
  const navigate = useNavigate();
  const etat = useEtatVersLecteur();
  const zone = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [taille, setTaille] = useState<{ largeur: number; hauteur: number } | null>(null);
  const [echelle, setEchelle] = useState(1);

  // Lecture du fichier → adresse « blob: » affichable (le dossier des cours n'est pas servi directement).
  useEffect(() => {
    let adresse: string | null = null;
    let annule = false;
    (async () => {
      try {
        const donnees = await readFile(await join(racine, ...fichier.cheminRelatif.split("/")));
        const extension = fichier.cheminRelatif.split(".").pop()!.toLowerCase();
        adresse = URL.createObjectURL(new Blob([donnees], { type: TYPES[extension] }));
        if (annule) return URL.revokeObjectURL(adresse);
        setUrl(adresse);
        await noterOuverture(chapitre.empreinte);
        void recharger();
      } catch (e) {
        if (!annule) setErreur(String(e));
      }
    })();
    return () => {
      annule = true;
      if (adresse) URL.revokeObjectURL(adresse); // libère la mémoire de l'image
    };
  }, [racine, fichier.cheminRelatif, chapitre.empreinte, recharger]);

  /** Zoom qui fait tenir l'image en largeur (marge comprise). */
  const zoomLargeur = () => (taille && zone.current ? (zone.current.clientWidth - 48) / taille.largeur : 1);
  /** Zoom d'ouverture : 100 %, réduit seulement si l'image est plus large que la fenêtre (comme les PDF). */
  const zoomParDefaut = () => Math.min(1, zoomLargeur());
  const zoomer = (facteur: number) => setEchelle((e) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, e * facteur)));

  // Raccourcis : Ctrl +/− zoom, flèches gauche / droite = chapitre précédent / suivant.
  useEffect(() => {
    function touche(e: KeyboardEvent) {
      // Pas de raccourci pendant la saisie d'une note.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        zoomer(PAS_ZOOM);
      } else if (e.ctrlKey && e.key === "-") {
        e.preventDefault();
        zoomer(1 / PAS_ZOOM);
      } else if (e.key === "ArrowRight" && suivant) {
        navigate(`/chapitre/${idVoisin(suivant, enVersionMobile)}`, { viewTransition: true, state: etat });
      } else if (e.key === "ArrowLeft" && precedent) {
        navigate(`/chapitre/${idVoisin(precedent, enVersionMobile)}`, { viewTransition: true, state: etat });
      }
    }
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [navigate, precedent, suivant, etat, enVersionMobile]);

  // Ctrl + molette = zoom (passive: false pour bloquer le zoom de toute la fenêtre).
  useEffect(() => {
    const element = zone.current!;
    function molette(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomer(e.deltaY < 0 ? PAS_ZOOM : 1 / PAS_ZOOM);
    }
    element.addEventListener("wheel", molette, { passive: false });
    return () => element.removeEventListener("wheel", molette);
  }, []);

  return (
    <div className={`${styles.lecteur} ${pleinEcran.actif ? styles.pleinEcran : ""}`}>
      <div className={styles.avancement} aria-hidden="true" />
      <EnteteLecteur position={position} />

      <div className={styles.bureau}>
        {erreur && (
          <div className={styles.message}>
            <p>
              Impossible d'ouvrir cette image. Elle a peut-être été déplacée, supprimée ou elle est endommagée.
              <br />
              <span className="gris">{erreur}</span>
            </p>
          </div>
        )}

        <div ref={zone} className={`${styles.conteneur} ${styles.zoneImage}`} tabIndex={0} aria-label={`Image : ${chapitre.titre}`}>
          {url && (
            <img
              src={url}
              alt={chapitre.titre}
              className={styles.image}
              onLoad={(e) => {
                // Image chargée : on connaît sa taille, on applique le zoom d'ouverture.
                const t = { largeur: e.currentTarget.naturalWidth, hauteur: e.currentTarget.naturalHeight };
                setTaille(t);
                setEchelle(Math.min(1, ((zone.current?.clientWidth ?? 0) - 48) / t.largeur));
              }}
              style={taille ? { width: taille.largeur * echelle, height: taille.hauteur * echelle } : { visibility: "hidden" }}
            />
          )}
        </div>

        <div className={`${styles.outils} ${pleinEcran.barreVisible ? "" : styles.barreCachee}`} role="toolbar" aria-label="Navigation et zoom">
          <BoutonVoisin voisin={precedent} sens="precedent" enVersionMobile={enVersionMobile} />
          <span className={styles.separateur} />
          <button type="button" className="btn btn-icone btn-fantome" aria-label="Zoom arrière" onClick={() => zoomer(1 / PAS_ZOOM)}>
            <Icone nom="moins" />
          </button>
          <button
            type="button"
            className={`btn btn-fantome ${styles.zoom}`}
            title="Revenir à 100 %"
            aria-label={`Zoom ${Math.round(echelle * 100)} %, revenir à 100 %`}
            onClick={() => setEchelle(zoomParDefaut())}
          >
            {Math.round(echelle * 100)} %
          </button>
          <button type="button" className="btn btn-icone btn-fantome" aria-label="Zoom avant" onClick={() => zoomer(PAS_ZOOM)}>
            <Icone nom="plus" />
          </button>
          <button type="button" className="btn btn-icone btn-fantome" aria-label="Ajuster à la largeur" onClick={() => setEchelle(zoomLargeur())}>
            <Icone nom="largeur" />
          </button>
          <BoutonPleinEcran pleinEcran={pleinEcran} />
          <span className={styles.separateur} />
          <BoutonVoisin voisin={suivant} sens="suivant" enVersionMobile={enVersionMobile} />
        </div>
      </div>
    </div>
  );
}

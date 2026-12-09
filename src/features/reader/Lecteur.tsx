// Lecteur PDF : pages défilantes (PDFViewer de pdf.js), zoom, aller à une page, recherche Ctrl+F,
// statut / favori, chapitre précédent / suivant, et mémorisation de la dernière page lue.
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { join } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import "pdfjs-dist/web/pdf_viewer.css";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { definirNbPages } from "../../db/chapitres";
import { ecrireParametre, lireParametre } from "../../db/parametres";
import { lireDernierePage, noterOuverture, noterPage } from "../../db/progression";
import { pdfjsLib } from "../../shared/pdf";
import { Icone } from "../../shared/ui";
import { situerChapitre } from "../library/arbre";
import { BarreRecherche } from "./BarreRecherche";
import { BoutonPleinEcran, BoutonVoisin, EnteteLecteur, estImage, type Position } from "./communs";
import { usePleinEcran, type PleinEcran } from "./pleinEcran";
import { VueImage } from "./VueImage";
import { EventBus, PDFFindController, PDFLinkService, PDFViewer } from "./visionneuse";
import styles from "./Lecteur.module.css";


/**
 * Zoom d'ouverture : 100 % (taille réelle). Si la page est plus large que la fenêtre,
 * on la réduit juste assez pour qu'elle tienne en largeur.
 */
function zoomParDefaut(vue: PDFViewer) {
  vue.currentScaleValue = "page-width";
  if (vue.currentScale > 1) vue.currentScale = 1;
}

/** Modes d'affichage de pdf.js : une page, ou deux pages côte à côte (1-2, 3-4…). */
const UNE_PAGE = 0;
const DEUX_PAGES = 1; // SpreadMode.ODD : chaque paire commence par une page impaire

/** Route /chapitre/:id?page=N&q=terme */
export function Lecteur() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { arbre, arbreComplet, racine } = useBibliotheque();
  // Arbre affiché d'abord (voisins du mode choisi), sinon l'arbre complet (fiche masquée ouverte depuis la recherche).
  const position = situerChapitre(arbre, Number(id)) ?? situerChapitre(arbreComplet, Number(id));
  // Au-dessus du `key` des vues : le plein écran survit au passage d'un chapitre à l'autre.
  const pleinEcran = usePleinEcran();

  if (!position || !racine) {
    return (
      <main className={styles.message}>
        <p>Ce chapitre n'existe plus (fichier renommé ou supprimé).</p>
        <Link viewTransition to="/" className="btn">Retour à l'accueil</Link>
      </main>
    );
  }
  // Une image a sa propre vue (pas de pdf.js).
  if (estImage(position.fichier.cheminRelatif)) {
    return <VueImage key={position.fichier.id} position={position} racine={racine} pleinEcran={pleinEcran} />;
  }
  // `key` : changer de chapitre recrée entièrement la vue (nouvelle visionneuse, état remis à zéro).
  return (
    <VueLecteur
      key={position.fichier.id}
      position={position}
      racine={racine}
      pleinEcran={pleinEcran}
      pageDemandee={Number(params.get("page")) || null}
      termeDemande={params.get("q")}
    />
  );
}

interface Props {
  position: Position;
  racine: string;
  pageDemandee: number | null;
  termeDemande: string | null;
  pleinEcran: PleinEcran;
}

function VueLecteur({ position, racine, pageDemandee, termeDemande, pleinEcran }: Props) {
  // chapitre : la fiche (statut, favori) ; fichier : la version lue (PC ou mobile), dont on mémorise la page.
  const { chapitre, fichier, precedent, suivant, enVersionMobile } = position;
  const { recharger } = useBibliotheque();

  const conteneur = useRef<HTMLDivElement>(null);
  const visionneuse = useRef<PDFViewer | null>(null);
  const bus = useRef<EventBus | null>(null);
  const champRecherche = useRef<HTMLInputElement>(null);

  // null tant que la visionneuse n'a affiché aucune page : on n'enregistre rien avant.
  const [page, setPage] = useState<number | null>(null);
  const [nbPages, setNbPages] = useState(fichier.nbPages ?? 0);
  const [echelle, setEchelle] = useState(1);
  // Affichage sur deux pages : préférence mémorisée (table parametre), proposée seulement si le PDF a 2 pages ou plus.
  const [deuxPages, setDeuxPages] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [champPage, setChampPage] = useState("1");
  const [rechercheOuverte, setRechercheOuverte] = useState(Boolean(termeDemande));
  const [terme, setTerme] = useState(termeDemande ?? "");
  const [resultats, setResultats] = useState({ current: 0, total: 0 });

  /** Lance (ou poursuit) la recherche dans le chapitre. */
  const chercher = useCallback((texte: string, suivante: "nouvelle" | "suivant" | "precedent" = "nouvelle") => {
    bus.current?.dispatch("find", {
      source: null,
      type: suivante === "nouvelle" ? "" : "again",
      query: texte,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: suivante === "precedent",
      matchDiacritics: false, // « cle » trouve « clé »
    });
  }, []);

  // --- Chargement du PDF et création de la visionneuse (une seule fois par chapitre). ---
  useEffect(() => {
    let annule = false;
    // Tâche de chargement pdf.js : la détruire libère le document et la mémoire.
    let chargement: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    // Page d'ouverture : celle demandée (recherche), sinon la dernière lue (relue en base au chargement).
    let pageDepart = pageDemandee ?? 1;
    let deuxPagesPrefere = false;

    const eventBus = new EventBus();
    const liens = new PDFLinkService({ eventBus });
    const recherche = new PDFFindController({ eventBus, linkService: liens });
    const vue = new PDFViewer({ container: conteneur.current!, eventBus, linkService: liens, findController: recherche });
    liens.setViewer(vue);
    bus.current = eventBus;
    visionneuse.current = vue;

    // Les pages sont prêtes : largeur de page, puis aller à la bonne page.
    eventBus.on("pagesinit", () => {
      // Le mode deux pages doit être posé AVANT le zoom : « largeur de page » tient alors compte des deux pages.
      if (deuxPagesPrefere && vue.pagesCount > 1) {
        vue.spreadMode = DEUX_PAGES;
        setDeuxPages(true);
      }
      zoomParDefaut(vue);
      vue.currentPageNumber = Math.min(pageDepart, vue.pagesCount) || 1;
      if (termeDemande) chercher(termeDemande);
    });
    eventBus.on("pagechanging", (e: { pageNumber: number }) => {
      setPage(e.pageNumber);
      setChampPage(String(e.pageNumber));
    });
    eventBus.on("scalechanging", (e: { scale: number }) => setEchelle(e.scale));
    eventBus.on("updatefindmatchescount", (e: { matchesCount: { current: number; total: number } }) =>
      setResultats(e.matchesCount),
    );
    eventBus.on("updatefindcontrolstate", (e: { matchesCount?: { current: number; total: number } }) =>
      e.matchesCount && setResultats(e.matchesCount),
    );

    (async () => {
      try {
        const chemin = await join(racine, ...fichier.cheminRelatif.split("/"));
        if (!pageDemandee) pageDepart = await lireDernierePage(fichier.empreinte);
        deuxPagesPrefere = (await lireParametre("double_page")) === "1";
        const donnees = await readFile(chemin);
        chargement = pdfjsLib.getDocument({ data: donnees });
        const pdf = await chargement.promise;
        if (annule) return;
        vue.setDocument(pdf);
        liens.setDocument(pdf);
        setNbPages(pdf.numPages);
        // Le nombre de pages sert aussi à l'accueil (« Page 3 sur 18 »).
        if (fichier.nbPages !== pdf.numPages) await definirNbPages(fichier.empreinte, pdf.numPages);
        await noterOuverture(chapitre.empreinte);
        void recharger();
      } catch (e) {
        if (!annule) setErreur(String(e));
      }
    })();

    return () => {
      annule = true;
      void chargement?.destroy(); // libère la mémoire et le worker
    };
    // Tableau vide : la visionneuse n'est créée qu'une fois ; un autre chapitre = un autre composant (`key`).
  }, []);

  // --- Mémoriser la page courante (1 s après le dernier changement, et en quittant). ---
  const pageCourante = useRef(page);
  pageCourante.current = page;
  useEffect(() => {
    if (page === null) return;
    const minuterie = setTimeout(() => void noterPage(fichier.empreinte, page), 1000);
    return () => clearTimeout(minuterie);
  }, [page, fichier.empreinte]);
  // En quittant : enregistrer, puis recharger l'arbre pour que l'accueil affiche la bonne page.
  useEffect(
    () => () => {
      if (pageCourante.current !== null) void noterPage(fichier.empreinte, pageCourante.current).then(recharger);
    },
    [fichier.empreinte, recharger],
  );

  // --- Raccourcis clavier. ---
  useEffect(() => {
    function touche(e: KeyboardEvent) {
      const vue = visionneuse.current;
      if (!vue) return;
      const dansUnChamp = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.ctrlKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setRechercheOuverte(true);
        setTimeout(() => champRecherche.current?.select(), 0);
      } else if (e.key === "Escape" && rechercheOuverte) {
        fermerRecherche();
      } else if (e.ctrlKey && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        vue.increaseScale();
      } else if (e.ctrlKey && e.key === "-") {
        e.preventDefault();
        vue.decreaseScale();
      } else if (!dansUnChamp && e.key === "ArrowRight") {
        vue.nextPage();
      } else if (!dansUnChamp && e.key === "ArrowLeft") {
        vue.previousPage();
      }
    }
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  // Ctrl + molette = zoom (passive: false pour pouvoir bloquer le zoom de la fenêtre entière).
  useEffect(() => {
    const zone = conteneur.current!;
    function molette(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (e.deltaY < 0) visionneuse.current?.increaseScale();
      else visionneuse.current?.decreaseScale();
    }
    zone.addEventListener("wheel", molette, { passive: false });
    return () => zone.removeEventListener("wheel", molette);
  }, []);

  function fermerRecherche() {
    setRechercheOuverte(false);
    bus.current?.dispatch("findbarclose", { source: null });
    conteneur.current?.focus();
  }

  function allerPage(e: FormEvent) {
    e.preventDefault();
    const n = Math.round(Number(champPage));
    if (visionneuse.current && n >= 1 && n <= nbPages) visionneuse.current.currentPageNumber = n;
    else setChampPage(String(page ?? 1)); // saisie invalide : on remet la page actuelle
  }

  function basculerDeuxPages() {
    const vue = visionneuse.current;
    if (!vue) return;
    const actif = !deuxPages;
    const page = vue.currentPageNumber;
    vue.spreadMode = actif ? DEUX_PAGES : UNE_PAGE;
    zoomParDefaut(vue); // la page (ou la paire) doit tenir dans la fenêtre
    vue.currentPageNumber = page; // rester sur la même page après le changement de mise en page
    setDeuxPages(actif);
    void ecrireParametre("double_page", actif ? "1" : "0");
  }

  return (
    <div className={`${styles.lecteur} ${pleinEcran.actif ? styles.pleinEcran : ""}`}>
      {/* Fine barre d'avancement dans le chapitre. */}
      <div className={styles.avancement} aria-hidden="true">
        <span style={{ width: nbPages && page ? `${(page * 100) / nbPages}%` : 0 }} />
      </div>

      <EnteteLecteur position={position} />

      <div className={styles.bureau}>
        {rechercheOuverte && (
          <BarreRecherche
            champ={champRecherche}
            terme={terme}
            resultats={resultats}
            onChange={(t) => {
              setTerme(t);
              chercher(t);
            }}
            onSuivant={() => chercher(terme, "suivant")}
            onPrecedent={() => chercher(terme, "precedent")}
            onFermer={fermerRecherche}
          />
        )}

        {erreur && (
          <div className={styles.message}>
            <p>
              Impossible d'ouvrir ce PDF. Il a peut-être été déplacé, supprimé ou il est endommagé.
              <br />
              <span className="gris">{erreur}</span>
            </p>
            <Link viewTransition to={`/cours/${position.cours.id}`} className="btn">Retour au cours</Link>
          </div>
        )}

        {/* PDFViewer exige un conteneur en position absolue contenant un div « pdfViewer ». */}
        <div ref={conteneur} className={styles.conteneur} tabIndex={0} aria-label={`Document : ${chapitre.titre}`}>
          <div className="pdfViewer" />
        </div>

        <div className={`${styles.outils} ${pleinEcran.barreVisible ? "" : styles.barreCachee}`} role="toolbar" aria-label="Navigation et zoom">
          <BoutonVoisin voisin={precedent} sens="precedent" enVersionMobile={enVersionMobile} />
          <span className={styles.separateur} />
          <button type="button" className="btn btn-icone btn-fantome" aria-label="Zoom arrière" onClick={() => visionneuse.current?.decreaseScale()}>
            <Icone nom="moins" />
          </button>
          <button
            type="button"
            className={`btn btn-fantome ${styles.zoom}`}
            title="Revenir à 100 %"
            aria-label={`Zoom ${Math.round(echelle * 100)} %, revenir à 100 %`}
            onClick={() => visionneuse.current && zoomParDefaut(visionneuse.current)}
          >
            {Math.round(echelle * 100)} %
          </button>
          <button type="button" className="btn btn-icone btn-fantome" aria-label="Zoom avant" onClick={() => visionneuse.current?.increaseScale()}>
            <Icone nom="plus" />
          </button>
          <button
            type="button"
            className="btn btn-icone btn-fantome"
            aria-label="Ajuster à la largeur"
            onClick={() => visionneuse.current && (visionneuse.current.currentScaleValue = "page-width")}
          >
            <Icone nom="largeur" />
          </button>
          {nbPages > 1 && (
            <button
              type="button"
              className={`btn btn-icone btn-fantome ${deuxPages ? styles.outilActif : ""}`}
              aria-pressed={deuxPages}
              aria-label="Afficher deux pages côte à côte"
              title={deuxPages ? "Revenir à une page" : "Deux pages côte à côte"}
              onClick={basculerDeuxPages}
            >
              <Icone nom="deuxPages" />
            </button>
          )}
          <BoutonPleinEcran pleinEcran={pleinEcran} />
          <span className={styles.separateur} />
          <form onSubmit={allerPage} className={styles.page}>
            <label htmlFor="page" className="gris">Page</label>
            <input id="page" inputMode="numeric" value={champPage} onChange={(e) => setChampPage(e.target.value)} onBlur={allerPage} />
            <span className="gris">sur {nbPages || "…"}</span>
          </form>
          <span className={styles.separateur} />
          <BoutonVoisin voisin={suivant} sens="suivant" enVersionMobile={enVersionMobile} />
        </div>
      </div>
    </div>
  );
}

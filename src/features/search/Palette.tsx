// Palette de recherche (Ctrl+K) : titres de cours / sous-modules / chapitres, notes, puis texte des PDF.
// Syntaxe : "expression exacte", -mot pour exclure (voir requete.ts).
// Accessibilité : <dialog> natif (focus piégé, Échap ferme), champ « combobox » + liste « listbox ».
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { chercherTexte, type ResultatTexte } from "../../db/recherche";
import { toutesLesNotes } from "../../db/notes";
import type { Note } from "../sync/echange";
import { Icone } from "../../shared/ui";
import { cheminLisible, situerChapitre, tousLesChapitres } from "../library/arbre";
import { chercherNotes, chercherTitres, decouperExtrait, requeteFts } from "./requete";
import styles from "./Palette.module.css";
import { useEtatVersLecteur } from "../reader/origine";

/** Événement qui ouvre la palette depuis n'importe quel bouton (ex. la loupe de la barre du haut). */
export const OUVRIR_RECHERCHE = "revisions:recherche";

/** Un résultat affiché : lien à suivre + contenu. */
interface Ligne {
  cle: string;
  lien: string;
  titre: string;
  chemin: string;
  page?: number;
  extrait?: string;
}

export function Palette() {
  const dialogue = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { arbre, arbreComplet, modeAffichage, lienChapitre } = useBibliotheque();
  const [notes, setNotes] = useState<Note[]>([]);
  const etat = useEtatVersLecteur();
  const [saisie, setSaisie] = useState("");
  const [coursId, setCoursId] = useState<number | null>(null);
  const [texte, setTexte] = useState<ResultatTexte[]>([]);
  const [actif, setActif] = useState(0);

  // Ouverture : Ctrl+K partout dans l'app, ou l'événement OUVRIR_RECHERCHE.
  useEffect(() => {
    const ouvrir = () => {
      void toutesLesNotes().then(setNotes); // relues à chaque ouverture : peu nombreuses, toujours à jour
      if (!dialogue.current?.open) dialogue.current?.showModal();
      // La recherche précédente reste, sélectionnée : taper la remplace, Entrée la rouvre.
      champ.current?.select();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ouvrir();
      }
    };
    window.addEventListener("keydown", touche);
    window.addEventListener(OUVRIR_RECHERCHE, ouvrir);
    return () => {
      window.removeEventListener("keydown", touche);
      window.removeEventListener(OUVRIR_RECHERCHE, ouvrir);
    };
  }, []);

  // Recherche dans le texte, 150 ms après la dernière frappe (évite une requête par touche).
  useEffect(() => {
    const requete = requeteFts(saisie);
    if (!requete) return setTexte([]);
    let perime = false;
    const minuterie = setTimeout(() => {
      chercherTexte(requete, coursId)
        .then((r) => !perime && setTexte(r))
        .catch(() => !perime && setTexte([])); // requête refusée par FTS5 : aucun résultat plutôt qu'une erreur
    }, 150);
    return () => {
      perime = true; // une réponse arrivée après une nouvelle frappe est ignorée
      clearTimeout(minuterie);
    };
  }, [saisie, coursId]);

  const titres: Ligne[] = useMemo(
    () => chercherTitres(arbre, saisie, coursId, lienChapitre).map((r) => ({ cle: r.lien, lien: r.lien, titre: r.libelle, chemin: r.chemin })),
    [arbre, saisie, coursId, lienChapitre],
  );
  const passages: Ligne[] = texte.flatMap((r) => {
    const position = situerChapitre(arbre, r.chapitreId);
    if (!position) return []; // chapitre supprimé depuis l'indexation, ou masqué par le mode d'affichage
    // Un passage trouvé dans les deux versions d'une fiche : on ne garde que celle du mode choisi.
    if (modeAffichage === "pc" && position.enVersionMobile && !position.chapitre.mobileSeul) return [];
    if (modeAffichage === "mobile" && !position.enVersionMobile) return [];
    return [{
      cle: `${r.chapitreId}-${r.page}`,
      // On transmet le terme au lecteur pour qu'il le surligne à l'ouverture.
      lien: `/chapitre/${r.chapitreId}?page=${r.page}&q=${encodeURIComponent(saisie.trim())}`,
      titre: position.chapitre.titre + (modeAffichage === "les_deux" && position.chapitre.versionMobile && position.enVersionMobile ? " (mobile)" : ""),
      chemin: cheminLisible(arbre, position.chapitre),
      page: r.page,
      extrait: r.extrait,
    }];
  });
  const lignesNotes: Ligne[] = useMemo(() => {
    const parEmpreinte = new Map(tousLesChapitres(arbreComplet).map((c) => [c.empreinte, c]));
    return chercherNotes(notes, saisie).flatMap((n) => {
      const c = parEmpreinte.get(n.empreinte);
      if (!c || (coursId !== null && c.coursId !== coursId)) return [];
      return [{ cle: `note-${n.id}`, lien: lienChapitre(c), titre: c.titre, chemin: cheminLisible(arbreComplet, c), extrait: n.texte.slice(0, 160) }];
    });
  }, [notes, saisie, coursId, arbreComplet, lienChapitre]);
  const toutes = [...titres, ...lignesNotes, ...passages];

  // Nouvelle recherche → on resélectionne le premier résultat.
  useEffect(() => setActif(0), [saisie, coursId]);

  function ouvrirLigne(ligne: Ligne | undefined) {
    if (!ligne) return;
    dialogue.current?.close();
    // Un résultat dans un chapitre ouvre le lecteur en se souvenant de la page de départ.
    navigate(ligne.lien, { viewTransition: true, state: ligne.lien.startsWith("/chapitre/") ? etat : undefined });
  }

  function clavier(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActif((i) => Math.min(i + 1, toutes.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActif((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      ouvrirLigne(toutes[actif]);
    }
  }

  // Garde le résultat actif visible quand on descend au clavier.
  useEffect(() => {
    document.getElementById(`res-${actif}`)?.scrollIntoView({ block: "nearest" });
  }, [actif]);

  const rendreLigne = (l: Ligne, index: number) => (
    <li
      key={l.cle}
      id={`res-${index}`}
      role="option"
      aria-selected={index === actif}
      className={styles.resultat}
      onMouseMove={() => setActif(index)}
      onClick={() => ouvrirLigne(l)}
    >
      {l.page ? <span className={styles.page}>p. {l.page}</span> : <Icone nom={l.cle.startsWith("note-") ? "note" : "fichier"} />}
      <span className={styles.corps}>
        <strong>{l.titre}</strong>
        {l.chemin && <span className="gris">{l.chemin}</span>}
        {l.extrait && (
          <span className={styles.extrait}>
            {decouperExtrait(l.extrait).map((m, i) => (m.trouve ? <mark key={i}>{m.texte}</mark> : <span key={i}>{m.texte}</span>))}
          </span>
        )}
      </span>
    </li>
  );

  return (
    <dialog
      ref={dialogue}
      className={styles.palette}
      aria-label="Rechercher dans mes cours"
      // Clic sur le fond assombri (en dehors de la boîte) : fermer.
      onClick={(e) => e.target === dialogue.current && dialogue.current.close()}
    >
      <div className={styles.entete}>
        <Icone nom="loupe" taille={22} />
        <input
          ref={champ}
          role="combobox"
          aria-expanded={toutes.length > 0}
          aria-controls="resultats-recherche"
          aria-activedescendant={toutes.length ? `res-${actif}` : undefined}
          aria-label="Rechercher"
          placeholder='Rechercher… ("expression exacte", -mot pour exclure)'
          autoFocus
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={clavier}
        />
        <label htmlFor="filtre-cours" className="sr-only">Limiter à un cours</label>
        <select id="filtre-cours" value={coursId ?? ""} onChange={(e) => setCoursId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Tous les cours</option>
          {arbre.map((c) => (
            <option key={c.id} value={c.id}>{c.libelle}</option>
          ))}
        </select>
      </div>

      <ul id="resultats-recherche" role="listbox" aria-label="Résultats" className={styles.liste}>
        {titres.length > 0 && <li role="presentation" className={`gris ${styles.groupe}`}>Titres</li>}
        {titres.map((l, i) => rendreLigne(l, i))}
        {lignesNotes.length > 0 && <li role="presentation" className={`gris ${styles.groupe}`}>Dans tes notes</li>}
        {lignesNotes.map((l, i) => rendreLigne(l, titres.length + i))}
        {passages.length > 0 && <li role="presentation" className={`gris ${styles.groupe}`}>Dans le texte des PDF</li>}
        {passages.map((l, i) => rendreLigne(l, titres.length + lignesNotes.length + i))}
        {saisie.trim() && toutes.length === 0 && (
          <li role="presentation" className={`gris ${styles.vide}`}>
            Aucun résultat pour « {saisie.trim()} ». Les images et PDF scannés ne contiennent pas de texte cherchable : cherche par leur titre.
          </li>
        )}
      </ul>

      <div className={`gris ${styles.pied}`}>
        <span><span className="kbd">↑</span> <span className="kbd">↓</span> pour choisir</span>
        <span><span className="kbd">Entrée</span> pour ouvrir à la bonne page</span>
        <span><span className="kbd">Échap</span> pour fermer</span>
      </div>
    </dialog>
  );
}

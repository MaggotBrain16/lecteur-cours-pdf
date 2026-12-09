// Import manuel de PDF : bouton « Importer », ou glisser-déposer des fichiers sur la fenêtre.
// On choisit le cours puis le sous-module (existants ou nouveaux) ; Rust copie les fichiers,
// la surveillance du dossier met ensuite la bibliothèque à jour toute seule.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { Icone } from "../../shared/ui";
import { EXTENSIONS_IMAGES } from "../reader/communs";
import styles from "./Import.module.css";

/** Événement qui ouvre l'import ; `detail.coursId` présélectionne un cours. */
export const OUVRIR_IMPORT = "revisions:importer";
export const ouvrirImport = (coursId?: number) =>
  window.dispatchEvent(new CustomEvent(OUVRIR_IMPORT, { detail: { coursId } }));

interface Bilan {
  copies: string[];
  sautes: string[];
  erreurs: string[];
}

const NOUVEAU = "__nouveau__";
/** Fichiers acceptés : PDF et images. */
const EXTENSIONS = ["pdf", ...EXTENSIONS_IMAGES];
const estAccepte = (chemin: string) => EXTENSIONS.includes(chemin.split(".").pop()?.toLowerCase() ?? "");
const nomDeFichier = (chemin: string) => chemin.split(/[\\/]/).pop() ?? chemin;

export function Import() {
  const { arbre, racine } = useBibliotheque();
  const dialogue = useRef<HTMLDialogElement>(null);
  const [fichiers, setFichiers] = useState<string[]>([]);
  const [survol, setSurvol] = useState(false);
  const [cours, setCours] = useState(""); // nom de dossier, ou NOUVEAU
  const [nouveauCours, setNouveauCours] = useState("");
  const [sousModule, setSousModule] = useState("");
  const [nouveauSousModule, setNouveauSousModule] = useState("");
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Cours dans lesquels on peut importer (pas « Non classé », qui n'est pas un vrai dossier).
  // Ids négatifs : dossiers créés pour des fiches « mobile seulement », absents du disque (voir versions.ts).
  const coursExistants = arbre.filter((c) => !c.nonClasse && c.id > 0);
  const coursChoisi = coursExistants.find((c) => c.nomDossier === cours);
  const sousModulesExistants = coursChoisi?.sousModules.filter((s) => !s.nonClasse && s.id > 0) ?? [];

  function ouvrir(chemins: string[], coursId?: number) {
    setFichiers(chemins);
    setBilan(null);
    setErreur(null);
    const preselection = coursExistants.find((c) => c.id === coursId) ?? coursExistants[0];
    setCours(preselection?.nomDossier ?? NOUVEAU);
    setSousModule(preselection?.sousModules.find((s) => !s.nonClasse)?.nomDossier ?? NOUVEAU);
    if (!dialogue.current?.open) dialogue.current?.showModal();
  }

  // Bouton « Importer » : on demande d'abord les fichiers.
  useEffect(() => {
    async function surDemande(e: Event) {
      const choix = await open({
        multiple: true,
        title: "Fichiers à importer",
        filters: [{ name: "PDF et images", extensions: EXTENSIONS }],
      });
      if (choix?.length) ouvrir(choix, (e as CustomEvent<{ coursId?: number }>).detail?.coursId);
    }
    window.addEventListener(OUVRIR_IMPORT, surDemande);
    return () => window.removeEventListener(OUVRIR_IMPORT, surDemande);
  });

  // Glisser-déposer de fichiers depuis l'explorateur Windows (événement natif de Tauri).
  useEffect(() => {
    const arret = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "over" || e.payload.type === "enter") setSurvol(true);
      else if (e.payload.type === "leave") setSurvol(false);
      else if (e.payload.type === "drop") {
        setSurvol(false);
        const acceptes = e.payload.paths.filter(estAccepte);
        if (acceptes.length) ouvrir(acceptes);
      }
    });
    return () => void arret.then((stop) => stop());
  });

  // Changer de cours : on propose son premier sous-module.
  function changerCours(valeur: string) {
    setCours(valeur);
    const c = coursExistants.find((x) => x.nomDossier === valeur);
    setSousModule(c?.sousModules.find((s) => !s.nonClasse)?.nomDossier ?? NOUVEAU);
  }

  async function importer(e: FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    try {
      const resultat = await invoke<Bilan>("import_pdfs", {
        racine,
        cours: cours === NOUVEAU ? nouveauCours : cours,
        sousModule: sousModule === NOUVEAU ? nouveauSousModule : sousModule,
        sources: fichiers,
      });
      setBilan(resultat);
    } catch (err) {
      setErreur(String(err)); // ex. « Nom de cours invalide »
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      {survol && (
        <div className={styles.depot} aria-hidden="true">
          <Icone nom="importer" taille={40} />
          Dépose tes PDF ou images pour les importer
        </div>
      )}

      <dialog ref={dialogue} className={styles.dialogue} aria-labelledby="titre-import">
        <h2 id="titre-import">
          Importer {fichiers.length} fichier{fichiers.length > 1 ? "s" : ""}
        </h2>
        <ul className={styles.fichiers}>
          {fichiers.map((f) => (
            <li key={f}>
              <Icone nom="fichier" /> {nomDeFichier(f)}
            </li>
          ))}
        </ul>

        {bilan ? (
          <div className={styles.bilan} role="status">
            {bilan.copies.length > 0 && (
              <p>
                {bilan.copies.length > 1
                  ? `${bilan.copies.length} fichiers copiés. Ils apparaissent dans la bibliothèque dans un instant.`
                  : "1 fichier copié. Il apparaît dans la bibliothèque dans un instant."}
              </p>
            )}
            {bilan.sautes.length > 0 && <p className="gris">Déjà présent{bilan.sautes.length > 1 ? "s" : ""} à l'identique : {bilan.sautes.join(", ")}.</p>}
            {bilan.erreurs.map((m) => (
              <p key={m} className={styles.erreur}>{m}</p>
            ))}
            <button type="button" className="btn btn-encre" onClick={() => dialogue.current?.close()} autoFocus>
              Fermer
            </button>
          </div>
        ) : (
          <form onSubmit={importer} className={styles.formulaire}>
            <label>
              Cours
              <select value={cours} onChange={(e) => changerCours(e.target.value)}>
                {coursExistants.map((c) => (
                  <option key={c.id} value={c.nomDossier}>{c.libelle}</option>
                ))}
                <option value={NOUVEAU}>Nouveau cours…</option>
              </select>
            </label>
            {cours === NOUVEAU && (
              <label>
                Nom du nouveau cours
                <input value={nouveauCours} onChange={(e) => setNouveauCours(e.target.value)} required autoFocus placeholder="ex. Réseaux" />
              </label>
            )}
            <label>
              Sous-module
              <select value={sousModule} onChange={(e) => setSousModule(e.target.value)}>
                {sousModulesExistants.map((s) => (
                  <option key={s.id} value={s.nomDossier}>{s.libelle}</option>
                ))}
                <option value={NOUVEAU}>Nouveau sous-module…</option>
              </select>
            </label>
            {sousModule === NOUVEAU && (
              <label>
                Nom du nouveau sous-module
                <input
                  value={nouveauSousModule}
                  onChange={(e) => setNouveauSousModule(e.target.value)}
                  required
                  placeholder="ex. Module 04 - Les vues"
                />
              </label>
            )}
            <p className="gris">Les fichiers sont copiés : les originaux ne bougent pas, aucun fichier existant n'est remplacé.</p>
            {erreur && <p className={styles.erreur} role="alert">{erreur}</p>}
            <div className={styles.actions}>
              <button type="button" className="btn" onClick={() => dialogue.current?.close()}>
                Annuler
              </button>
              <button type="submit" className="btn btn-encre" disabled={enCours}>
                <Icone nom="importer" /> Copier dans le dossier
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

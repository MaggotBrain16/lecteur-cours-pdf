// Ranger une fiche dans un autre dossier (cours / module existant, ou nouveau dossier créé pour l'occasion).
// Le fichier est réellement déplacé sur le disque, avec sa version mobile ; statut, favori et notes le suivent
// (ils sont liés au contenu du fichier, pas à son emplacement).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { Icone } from "../../shared/ui";
import styles from "../importer/Import.module.css";
import type { Chapitre } from "./arbre";
import { rangements } from "./versions";

const NOUVEAU = "__nouveau__";
const SANS_MODULE = "__sans__";

export function RangerFiche({ fiche, onFermer }: { fiche: Chapitre | null; onFermer: () => void }) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const { arbreComplet, racine } = useBibliotheque();
  const [cours, setCours] = useState("");
  const [nouveauCours, setNouveauCours] = useState("");
  const [module, setModule] = useState("");
  const [nouveauModule, setNouveauModule] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Cours proposés : ceux du disque (les dossiers « mobile seulement » n'existent pas côté PC), plus celui de la fiche.
  const coursFiche = fiche && arbreComplet.find((c) => c.id === fiche.coursId);
  const coursExistants = arbreComplet.filter((c) => !c.nonClasse && (c.id > 0 || c === coursFiche));
  const coursChoisi = coursExistants.find((c) => c.nomDossier === cours);
  const modulesExistants = coursChoisi?.sousModules.filter((s) => !s.nonClasse) ?? [];

  // Ouverture : on part du dossier actuel de la fiche.
  useEffect(() => {
    if (!fiche) return dialogue.current?.close();
    const sm = coursFiche?.sousModules.find((s) => s.id === fiche.sousModuleId);
    setCours(coursFiche && !coursFiche.nonClasse ? coursFiche.nomDossier : NOUVEAU);
    setModule(sm && !sm.nonClasse ? sm.nomDossier : SANS_MODULE);
    setNouveauCours("");
    setNouveauModule("");
    setErreur(null);
    if (!dialogue.current?.open) dialogue.current?.showModal();
  }, [fiche, coursFiche]);

  function changerCours(valeur: string) {
    setCours(valeur);
    const c = coursExistants.find((x) => x.nomDossier === valeur);
    setModule(c?.sousModules.find((s) => !s.nonClasse)?.nomDossier ?? NOUVEAU);
  }

  async function ranger(e: FormEvent) {
    e.preventDefault();
    if (!fiche || !racine) return;
    setEnCours(true);
    setErreur(null);
    const nomCours = cours === NOUVEAU ? nouveauCours : cours;
    const nomModule = module === NOUVEAU ? nouveauModule : module === SANS_MODULE ? "" : module;
    try {
      for (const r of rangements(arbreComplet, fiche, nomCours, nomModule)) {
        await invoke<string>("deplacer_fiche", { racine, cheminRelatif: r.cheminRelatif, dossier: r.dossier });
      }
      onFermer(); // la surveillance du dossier met la bibliothèque à jour dans la seconde
    } catch (err) {
      setErreur(String(err)); // ex. « Nom de dossier invalide »
    } finally {
      setEnCours(false);
    }
  }

  return (
    <dialog ref={dialogue} className={styles.dialogue} aria-labelledby="titre-ranger" onClose={onFermer}>
      <h2 id="titre-ranger">Ranger la fiche</h2>
      <ul className={styles.fichiers}>
        <li>
          <Icone nom="fichier" /> {fiche?.titre}
          {fiche?.versionMobile && <span className="gris"> (et sa version mobile)</span>}
        </li>
      </ul>
      <form onSubmit={ranger} className={styles.formulaire}>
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
          Module
          <select value={module} onChange={(e) => setModule(e.target.value)}>
            {modulesExistants.map((s) => (
              <option key={s.id} value={s.nomDossier}>{s.libelle}</option>
            ))}
            <option value={SANS_MODULE}>Directement dans le cours</option>
            <option value={NOUVEAU}>Nouveau module…</option>
          </select>
        </label>
        {module === NOUVEAU && (
          <label>
            Nom du nouveau module
            <input value={nouveauModule} onChange={(e) => setNouveauModule(e.target.value)} required placeholder="ex. Module 04 - Les vues" />
          </label>
        )}
        <p className="gris">Le fichier est déplacé dans ton dossier de cours ; statut, favori et notes le suivent.</p>
        {erreur && <p className={styles.erreur} role="alert">{erreur}</p>}
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={() => dialogue.current?.close()}>
            Annuler
          </button>
          <button type="submit" className="btn btn-encre" disabled={enCours}>
            <Icone nom="dossier" /> Ranger ici
          </button>
        </div>
      </form>
    </dialog>
  );
}

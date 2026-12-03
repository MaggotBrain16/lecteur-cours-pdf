// Réglages › Mises à jour : cherche une version plus récente sur les releases GitHub, l'installe et relance l'app.
// Chaque mise à jour est signée : l'app refuse un fichier qui n'a pas été signé avec la clé du projet.
import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { Icone, Piste } from "../../shared/ui";
import styles from "./Reglages.module.css";

type Etat =
  | { type: "repos" }
  | { type: "recherche" }
  | { type: "a-jour" }
  | { type: "disponible"; maj: Update }
  | { type: "installation"; maj: Update; recu: number; total: number }
  | { type: "erreur"; message: string };

export function SectionMisesAJour() {
  const [version, setVersion] = useState("");
  const [etat, setEtat] = useState<Etat>({ type: "repos" });

  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);

  async function chercher() {
    setEtat({ type: "recherche" });
    try {
      const maj = await check();
      setEtat(maj ? { type: "disponible", maj } : { type: "a-jour" });
    } catch (e) {
      setEtat({ type: "erreur", message: `Recherche impossible (pas de connexion ?) : ${String(e)}` });
    }
  }

  async function installer(maj: Update) {
    let recu = 0;
    let total = 0;
    setEtat({ type: "installation", maj, recu, total });
    try {
      await maj.downloadAndInstall((ev) => {
        if (ev.event === "Started") total = ev.data.contentLength ?? 0;
        else if (ev.event === "Progress") recu += ev.data.chunkLength;
        setEtat({ type: "installation", maj, recu, total });
      });
      // Sous Windows, l'installeur ferme l'app tout seul ; ailleurs, on relance nous-mêmes.
      await relaunch();
    } catch (e) {
      setEtat({ type: "erreur", message: `Installation impossible : ${String(e)}` });
    }
  }

  const occupe = etat.type === "recherche" || etat.type === "installation";

  return (
    <section className={`carte ${styles.bloc}`} aria-labelledby="r-maj">
      <div>
        <h2 id="r-maj">Mises à jour</h2>
        <p className="gris">
          Les nouvelles versions sont publiées sur GitHub. L'installation garde ta bibliothèque, ta progression et tes
          favoris.
        </p>
      </div>
      <div className={styles.dossier}>
        <div className={styles.dossierTexte} aria-live="polite">
          <strong>Version installée : {version || "…"}</strong>
          {etat.type === "recherche" && <span className="gris">Recherche en cours…</span>}
          {etat.type === "a-jour" && <span className="gris">Tu as la dernière version.</span>}
          {etat.type === "erreur" && <span className="gris">{etat.message}</span>}
          {(etat.type === "disponible" || etat.type === "installation") && (
            <span>
              Version <strong>{etat.maj.version}</strong> disponible
              {etat.type === "installation" && " : téléchargement…"}
            </span>
          )}
          {etat.type === "installation" && (
            <Piste
              pourcentage={etat.total ? Math.round((etat.recu * 100) / etat.total) : 0}
              libelle="Téléchargement de la mise à jour"
            />
          )}
        </div>
        {etat.type === "disponible" ? (
          <button type="button" className="btn btn-rose" onClick={() => installer(etat.maj)}>
            Installer et redémarrer
          </button>
        ) : (
          <button type="button" className="btn" onClick={chercher} disabled={occupe}>
            <Icone nom="revoir" /> Rechercher une mise à jour
          </button>
        )}
      </div>
      {(etat.type === "disponible" || etat.type === "installation") && etat.maj.body && (
        <div className={styles.notes}>
          <strong>Nouveautés</strong>
          <p>{etat.maj.body}</p>
        </div>
      )}
    </section>
  );
}

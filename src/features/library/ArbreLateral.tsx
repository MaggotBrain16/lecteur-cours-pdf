// Arbre de navigation de la barre latérale : Accueil, Favoris, puis Cours ▸ Sous-modules.
// Accessibilité : chaque cours a un bouton de dépliage (aria-expanded) et un lien ; tout se parcourt avec Tab.
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { Icone } from "../../shared/ui";
import { situerChapitre, tousLesChapitres } from "./arbre";
import styles from "./ArbreLateral.module.css";

export function ArbreLateral() {
  const { arbre } = useBibliotheque();
  const { pathname } = useLocation();
  const [deplies, setDeplies] = useState<Set<number>>(new Set());
  const aRevoir = tousLesChapitres(arbre).filter((c) => c.statut === "a_revoir").length;

  // Le cours affiché (écran du cours ou d'un de ses chapitres) est toujours déplié.
  useEffect(() => {
    const [, type, id] = pathname.split("/");
    const coursId =
      type === "cours" ? Number(id) : type === "chapitre" ? situerChapitre(arbre, Number(id))?.cours.id : undefined;
    if (coursId !== undefined) setDeplies((d) => new Set(d).add(coursId));
  }, [pathname, arbre]);

  const basculer = (id: number) =>
    setDeplies((d) => {
      const copie = new Set(d);
      if (!copie.delete(id)) copie.add(id);
      return copie;
    });

  // NavLink ajoute la classe « actif » quand le lien correspond à la page affichée.
  const classe = ({ isActive }: { isActive: boolean }) => `${styles.lien} ${isActive ? styles.actif : ""}`;

  return (
    <nav aria-label="Bibliothèque" className={styles.arbre}>
      <ul>
        <li>
          <NavLink to="/" end className={classe}>
            <Icone nom="accueil" /> Accueil
          </NavLink>
        </li>
        <li>
          <NavLink to="/liste/favoris" className={classe}>
            <Icone nom="etoile" /> Favoris
          </NavLink>
        </li>
        <li>
          <NavLink to="/liste/a-revoir" className={classe}>
            <Icone nom="revoir" /> À revoir
            {aRevoir > 0 && <span className={`chip chip-a_revoir ${styles.compteur}`}>{aRevoir}</span>}
          </NavLink>
        </li>
      </ul>

      <div>
        <div className={`gris ${styles.titreSection}`}>Mes cours</div>
        <ul>
          {arbre.map((cours) => {
            const ouvert = deplies.has(cours.id);
            return (
              <li key={cours.id}>
                <div className={styles.ligneCours}>
                  <button
                    type="button"
                    className={styles.deplier}
                    aria-expanded={ouvert}
                    aria-label={`${ouvert ? "Replier" : "Déplier"} ${cours.libelle}`}
                    onClick={() => basculer(cours.id)}
                  >
                    <Icone nom={ouvert ? "chevronBas" : "chevronDroite"} taille={14} />
                  </button>
                  <NavLink to={`/cours/${cours.id}`} end className={classe}>
                    <span className={styles.pastille} style={{ background: cours.couleur }} />
                    <span className={styles.texte}>{cours.libelle}</span>
                    {cours.nonClasse && <IconeARanger />}
                  </NavLink>
                </div>
                {ouvert && (
                  <ul className={styles.sousListe}>
                    {cours.sousModules.map((sm) => (
                      <li key={sm.id}>
                        <NavLink to={`/cours/${cours.id}#sm-${sm.id}`} className={`${styles.lien} gris`}>
                          <span className={styles.texte}>{sm.libelle}</span>
                          {sm.nonClasse && <IconeARanger />}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <ul className={styles.bas}>
        <li>
          <NavLink to="/reglages" className={classe}>
            <Icone nom="reglages" /> Réglages
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}

/** Petit triangle orange : « ce dossier contient des PDF à ranger ». */
function IconeARanger() {
  return (
    <span className={styles.aRanger} role="img" aria-label="PDF à ranger dans un sous-module">
      <Icone nom="alerte" taille={16} />
    </span>
  );
}

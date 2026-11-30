// Exécute une tâche asynchrone sans jamais la lancer deux fois en parallèle.
// Si on la redemande pendant qu'elle tourne, elle sera relancée UNE seule fois à la fin
// (dix demandes pendant une exécution = une seule relance). Testé dans fileUnique.test.ts.

export function fileUnique(tache: () => Promise<void>): () => Promise<void> {
  let enCours: Promise<void> | null = null;
  let relanceDemandee = false;

  return function demander(): Promise<void> {
    if (enCours) {
      relanceDemandee = true;
      return enCours; // l'appelant attend la fin du cycle en cours (relance comprise)
    }
    enCours = (async () => {
      try {
        do {
          relanceDemandee = false;
          await tache();
        } while (relanceDemandee);
      } finally {
        // `finally` : même si la tâche échoue, on libère le verrou pour la prochaine demande.
        enCours = null;
      }
    })();
    return enCours;
  };
}

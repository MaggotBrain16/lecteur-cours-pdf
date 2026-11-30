// Connexion unique à la base SQLite (plugin-sql).
// Toutes les requêtes de l'app passent par `db()` : on ne charge la base qu'une fois.
import Database from "@tauri-apps/plugin-sql";

// Même nom que la constante BASE côté Rust (src-tauri/src/lib.rs) : c'est ce qui déclenche les migrations.
const BASE = "sqlite:revisions.db";

let connexion: Promise<Database> | null = null;

/** Renvoie la base, en l'ouvrant au premier appel. */
export function db(): Promise<Database> {
  // `??=` : on n'affecte que si `connexion` est encore null.
  connexion ??= Database.load(BASE);
  return connexion;
}

/**
 * Découpe `lignes` en lots et appelle `executer` avec, pour chaque lot, les marqueurs SQL
 * « ($1, $2), ($3, $4) … » et la liste aplatie des valeurs.
 * Sert aux INSERT multi-lignes et aux `IN (…)` : une requête par lot au lieu d'une par ligne.
 */
export async function parLots(
  lignes: unknown[][],
  executer: (marqueurs: string, valeurs: unknown[]) => Promise<unknown>,
  taille = 100,
): Promise<void> {
  for (let debut = 0; debut < lignes.length; debut += taille) {
    const lot = lignes.slice(debut, debut + taille);
    let n = 0;
    const marqueurs = lot.map((ligne) => `(${ligne.map(() => `$${++n}`).join(", ")})`).join(", ");
    await executer(marqueurs, lot.flat());
  }
}

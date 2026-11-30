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

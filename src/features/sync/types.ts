// Types échangés avec les commandes Rust (src-tauri/src/scan.rs).
// Les noms sont en camelCase car Rust les convertit avec `#[serde(rename_all = "camelCase")]`.

/** Un PDF déjà en base, envoyé à Rust pour éviter de recalculer son empreinte. */
export interface FichierConnu {
  cheminRelatif: string;
  taille: number;
  mtime: number;
  empreinte: string;
}

/** Un PDF trouvé sur le disque par `scan_root`. */
export interface FichierScanne extends FichierConnu {
  /** `null` : PDF posé à la racine. */
  cours: string | null;
  /** `null` : PDF posé directement dans le cours. */
  sousModule: string | null;
  titre: string;
}

export interface ScanResultat {
  fichiers: FichierScanne[];
  /** Fichiers illisibles pour l'instant (repris au prochain scan). */
  erreurs: string[];
}

// Point d'entrée de la partie Rust : on y enregistre les plugins et les commandes Tauri.
// Les commandes sont de fines enveloppes : la logique est dans les modules (scan…), testables seuls.

mod import;
mod partage;
mod scan;

use import::ImportResultat;
use partage::{EtatPartage, InfoPartage};
use scan::{FichierConnu, ScanResultat};
use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_fs::FsExt;

/// Message envoyé au front pendant le scan, pour la barre de progression.
#[derive(Clone, Serialize)]
struct ProgressionScan {
    fait: usize,
    total: usize,
}

/// Parcourt le dossier racine et renvoie tous les PDF avec leur empreinte.
/// `async` + `spawn_blocking` : le calcul tourne sur un autre fil, l'interface reste fluide.
#[tauri::command]
async fn scan_root(app: AppHandle, racine: String, connus: Vec<FichierConnu>) -> Result<ScanResultat, String> {
    tauri::async_runtime::spawn_blocking(move || {
        scan::scanner(&PathBuf::from(&racine), &connus, |fait, total| {
            // Si l'envoi échoue (fenêtre fermée), ce n'est pas grave : on ignore.
            let _ = app.emit("scan://progression", ProgressionScan { fait, total });
        })
    })
    .await
    .map_err(|e| e.to_string())? // le fil de calcul a planté
    .map_err(|e| format!("Dossier illisible : {e}")) // la racine est absente ou interdite
}

/// Copie des PDF dans <racine>/<cours>/<sous-module> (jamais d'écrasement). La surveillance du dossier
/// détecte ensuite les nouveaux fichiers et met la bibliothèque à jour.
#[tauri::command]
async fn import_pdfs(racine: String, cours: String, sous_module: String, sources: Vec<String>) -> Result<ImportResultat, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let sources: Vec<PathBuf> = sources.into_iter().map(PathBuf::from).collect();
        import::importer(&PathBuf::from(racine), &cours, &sous_module, &sources)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Autorise le front à lire (et surveiller) le dossier racine via le plugin fs.
/// À appeler au démarrage et après chaque changement de dossier.
#[tauri::command]
fn allow_root(app: AppHandle, racine: String) -> Result<(), String> {
    app.fs_scope()
        .allow_directory(&racine, true) // `true` = sous-dossiers compris
        .map_err(|e| e.to_string())
}

/// Active le partage Wi-Fi du dossier `racine` avec l'app mobile (lecture seule, protégé par `code`).
/// Rappeler la commande redémarre le serveur (changement de dossier ou de code).
#[tauri::command]
fn demarrer_partage(etat: State<EtatPartage>, racine: String, code: String) -> Result<InfoPartage, String> {
    etat.demarrer(PathBuf::from(racine), code)
}

#[tauri::command]
fn arreter_partage(etat: State<EtatPartage>) {
    etat.arreter();
}

/// Nom de la base, identique côté front (`src/db/client.ts`). Le fichier est créé dans le dossier de données de l'app.
const BASE: &str = "sqlite:revisions.db";

/// Liste ordonnée des migrations SQL. Ne jamais modifier une migration déjà livrée : en ajouter une nouvelle.
fn migrations() -> Vec<tauri_plugin_sql::Migration> {
    vec![tauri_plugin_sql::Migration {
        version: 1,
        description: "schema initial",
        sql: include_str!("../migrations/001_schema.sql"),
        kind: tauri_plugin_sql::MigrationKind::Up,
    }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                // Les migrations sont jouées automatiquement au premier chargement de la base par le front.
                .add_migrations(BASE, migrations())
                .build(),
        )
        .manage(EtatPartage::default())
        .invoke_handler(tauri::generate_handler![scan_root, import_pdfs, allow_root, demarrer_partage, arreter_partage])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}

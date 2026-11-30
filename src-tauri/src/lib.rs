// Point d'entrée de la partie Rust : on y enregistre les plugins et les commandes Tauri.
// Les commandes sont de fines enveloppes : la logique est dans les modules (scan…), testables seuls.

mod scan;

use scan::{FichierConnu, ScanResultat};
use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter};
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

/// Autorise le front à lire (et surveiller) le dossier racine via le plugin fs.
/// À appeler au démarrage et après chaque changement de dossier.
#[tauri::command]
fn allow_root(app: AppHandle, racine: String) -> Result<(), String> {
    app.fs_scope()
        .allow_directory(&racine, true) // `true` = sous-dossiers compris
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_sql::Builder::new().build())
        .invoke_handler(tauri::generate_handler![scan_root, allow_root])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}

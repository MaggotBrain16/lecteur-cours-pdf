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
use std::sync::Arc;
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

/// Range une fiche dans un autre dossier (`dossier` : 1 à 3 noms sous la racine, créés si besoin).
/// Renvoie le nouveau chemin relatif ; la surveillance du dossier met ensuite la bibliothèque à jour.
#[tauri::command]
async fn deplacer_fiche(racine: String, chemin_relatif: String, dossier: Vec<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || import::deplacer(&PathBuf::from(racine), &chemin_relatif, &dossier))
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

/// Active le partage Wi-Fi du dossier `racine` avec l'app mobile (protégé par `code`).
/// Rappeler la commande redémarre le serveur (changement de dossier ou de code).
/// Les changements faits sur le téléphone (ordre, notes) arrivent au front par l'événement « partage://operations ».
#[tauri::command]
fn demarrer_partage(app: AppHandle, etat: State<EtatPartage>, racine: String, code: String) -> Result<InfoPartage, String> {
    let sur_operations: partage::SurOperations = Arc::new(move |operations| {
        let _ = app.emit("partage://operations", operations);
    });
    etat.demarrer(PathBuf::from(racine), code, sur_operations)
}

/// Ordre, notes… que le téléphone récupère sur /api/etat (JSON préparé par le front).
#[tauri::command]
fn publier_etat_partage(etat: State<EtatPartage>, contenu: String) {
    etat.publier(contenu);
}

#[tauri::command]
fn arreter_partage(etat: State<EtatPartage>) {
    etat.arreter();
}

/// Nom de la base, identique côté front (`src/db/client.ts`). Le fichier est créé dans le dossier de données de l'app.
const BASE: &str = "sqlite:revisions.db";

/// Liste ordonnée des migrations SQL. Ne jamais modifier une migration déjà livrée : en ajouter une nouvelle.
fn migrations() -> Vec<tauri_plugin_sql::Migration> {
    vec![
        tauri_plugin_sql::Migration {
            version: 1,
            description: "schema initial",
            sql: en_crlf(include_str!("../migrations/001_schema.sql")),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 2,
            description: "notes",
            sql: en_crlf(include_str!("../migrations/002_notes.sql")),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
        tauri_plugin_sql::Migration {
            version: 3,
            description: "place dans le cours",
            sql: en_crlf(include_str!("../migrations/003_position.sql")),
            kind: tauri_plugin_sql::MigrationKind::Up,
        },
    ]
}

/// sqlx enregistre l'empreinte (SHA-384) du texte de chaque migration et refuse d'ouvrir la base si elle change.
/// La v1.0.0 a été compilée avec des fins de ligne Windows (CRLF) : on les impose, quelle que soit la façon dont
/// Git a extrait le fichier (LF sur GitHub Actions), sinon les bases existantes ne s'ouvrent plus.
fn en_crlf(sql: &str) -> &'static str {
    Box::leak(sql.replace("\r\n", "\n").replace('\n', "\r\n").into_boxed_str())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                // Les migrations sont jouées automatiquement au premier chargement de la base par le front.
                .add_migrations(BASE, migrations())
                .build(),
        )
        .manage(EtatPartage::default())
        .invoke_handler(tauri::generate_handler![
            scan_root,
            import_pdfs,
            deplacer_fiche,
            allow_root,
            demarrer_partage,
            arreter_partage,
            publier_etat_partage
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}

#[cfg(test)]
mod tests {
    use sha2::{Digest, Sha384};

    /// Empreinte enregistrée par la v1.0.0 dans les bases existantes (table `_sqlx_migrations`).
    /// Si ce test échoue, les utilisateurs déjà installés verraient l'app bloquée sur « Chargement ».
    const EMPREINTE_V1: &str = "73cec7f3918c46fa69dede3fbce36f64071668a117b26f496387d74e2dd8da2f4ee00275eee0d14d2c439e21adfdcbac";

    #[test]
    fn la_migration_1_garde_l_empreinte_de_la_v1_0_0() {
        let sql = super::migrations()[0].sql;
        let empreinte: String = Sha384::digest(sql.as_bytes()).iter().map(|o| format!("{o:02x}")).collect();
        assert_eq!(empreinte, EMPREINTE_V1);
    }
}

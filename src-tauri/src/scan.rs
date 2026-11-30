//! Parcours du dossier racine et calcul des empreintes des documents (PDF et images).
//!
//! Organisation attendue sur le disque :
//!   racine/Cours/Sous-module/Chapitre.pdf
//! Ce module ne touche PAS à la base de données : il renvoie seulement
//! la liste des PDF trouvés. C'est le front qui décide quoi en faire.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::Path;
use std::time::UNIX_EPOCH;

/// Un fichier déjà connu en base : sert de cache pour ne pas recalculer
/// l'empreinte d'un fichier qui n'a pas changé.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FichierConnu {
    pub chemin_relatif: String,
    pub taille: u64,
    pub mtime: i64,
    pub empreinte: String,
}

/// Un PDF trouvé pendant le scan.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FichierScanne {
    /// Chemin depuis la racine, toujours avec des « / » (ex. "SQL/Module 01/Les tables.pdf").
    pub chemin_relatif: String,
    /// Nom du dossier de cours ; `None` si le PDF est posé directement à la racine.
    pub cours: Option<String>,
    /// Nom du dossier de sous-module ; `None` si le PDF est posé directement dans le cours.
    pub sous_module: Option<String>,
    /// Titre du chapitre : nom du fichier sans « .pdf ».
    /// Pour un PDF rangé plus profond (niveau 3+), les sous-dossiers sont gardés : "TP / exo".
    pub titre: String,
    pub taille: u64,
    /// Date de dernière modification, en millisecondes depuis 1970.
    pub mtime: i64,
    /// Empreinte BLAKE3 du contenu, en hexadécimal.
    pub empreinte: String,
}

/// Résultat complet d'un scan.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResultat {
    pub fichiers: Vec<FichierScanne>,
    /// Fichiers illisibles (verrouillés, en cours de copie…) : ils seront repris au prochain scan.
    pub erreurs: Vec<String>,
}

/// Un PDF repéré sur le disque, avant le calcul de son empreinte.
struct Candidat {
    chemin_relatif: String,
    cours: Option<String>,
    sous_module: Option<String>,
    titre: String,
}

/// Parcourt `racine` et renvoie tous les PDF trouvés avec leur empreinte.
///
/// - `connus` : fichiers déjà en base ; si taille et date sont identiques, on réutilise l'empreinte.
/// - `progression(fait, total)` : appelée après chaque fichier traité (pour la barre de progression).
///
/// Renvoie une erreur seulement si la racine elle-même est illisible.
pub fn scanner(
    racine: &Path,
    connus: &[FichierConnu],
    mut progression: impl FnMut(usize, usize),
) -> io::Result<ScanResultat> {
    // 1. Repérer les PDF (rapide : on ne lit pas encore leur contenu).
    // On lit la racine ici avec `?` : si elle est absente, inutile d'aller plus loin.
    fs::read_dir(racine)?;
    let mut candidats = Vec::new();
    let mut erreurs = Vec::new();
    lister(racine, &[], &mut candidats, &mut erreurs);
    // Ordre stable : deux scans identiques donnent la même liste.
    candidats.sort_by(|a, b| a.chemin_relatif.cmp(&b.chemin_relatif));

    // 2. Indexer le cache par chemin pour le retrouver en temps constant.
    let cache: HashMap<&str, &FichierConnu> = connus
        .iter()
        .map(|f| (f.chemin_relatif.as_str(), f))
        .collect();

    // 3. Calculer (ou réutiliser) l'empreinte de chaque PDF.
    let total = candidats.len();
    let mut fichiers = Vec::with_capacity(total);
    for (i, c) in candidats.into_iter().enumerate() {
        let chemin = racine.join(&c.chemin_relatif);
        match decrire_fichier(&chemin, cache.get(c.chemin_relatif.as_str()).copied()) {
            Ok((taille, mtime, empreinte)) => fichiers.push(FichierScanne {
                chemin_relatif: c.chemin_relatif,
                cours: c.cours,
                sous_module: c.sous_module,
                titre: c.titre,
                taille,
                mtime,
                empreinte,
            }),
            // Un fichier illisible ne doit jamais arrêter tout le scan.
            Err(e) => erreurs.push(format!("{} : {}", c.chemin_relatif, e)),
        }
        progression(i + 1, total);
    }

    Ok(ScanResultat { fichiers, erreurs })
}

/// Parcourt `dossier` (et ses sous-dossiers) et ajoute chaque PDF trouvé à `sortie`.
///
/// `chemin` = noms des dossiers traversés depuis la racine. Sa longueur donne le niveau :
///   []                      → racine : PDF sans cours ni sous-module (« Non classé »)
///   ["SQL"]                 → cours  : PDF sans sous-module (« Non classé » du cours)
///   ["SQL", "Module 01"]    → sous-module : cas normal
///   ["SQL", "Module 01", "TP"] → plus profond : rattaché au sous-module, titre « TP / … »
fn lister(dossier: &Path, chemin: &[String], sortie: &mut Vec<Candidat>, erreurs: &mut Vec<String>) {
    let entrees = match fs::read_dir(dossier) {
        Ok(e) => e,
        // Dossier illisible : on le signale et on continue avec les autres.
        Err(e) => return erreurs.push(format!("{} : {}", chemin.join("/"), e)),
    };
    for entree in entrees.flatten() {
        let nom = entree.file_name().to_string_lossy().into_owned();
        if est_ignore(&nom) {
            continue;
        }
        // `file_type()` ne suit pas les raccourcis (liens symboliques) : pas de boucle infinie possible.
        let Ok(type_) = entree.file_type() else { continue };
        if type_.is_dir() {
            let mut sous_chemin = chemin.to_vec();
            sous_chemin.push(nom);
            lister(&entree.path(), &sous_chemin, sortie, erreurs);
        } else if type_.is_file() && est_document(&nom) {
            sortie.push(candidat(chemin, &nom));
        }
    }
}

/// Construit le candidat d'un PDF nommé `nom`, situé dans les dossiers `chemin`.
fn candidat(chemin: &[String], nom: &str) -> Candidat {
    let mut morceaux = chemin.to_vec();
    morceaux.push(nom.to_string());
    // Au-delà du sous-module (index 2+), les dossiers font partie du titre : "TP / exo".
    let mut titre: Vec<String> = chemin.iter().skip(2).cloned().collect();
    titre.push(sans_extension(nom));
    Candidat {
        chemin_relatif: morceaux.join("/"),
        cours: chemin.first().cloned(),
        sous_module: chemin.get(1).cloned(),
        titre: titre.join(" / "),
    }
}

/// Lit taille et date du fichier, puis renvoie l'empreinte (réutilisée si le fichier n'a pas bougé).
fn decrire_fichier(chemin: &Path, connu: Option<&FichierConnu>) -> io::Result<(u64, i64, String)> {
    let meta = fs::metadata(chemin)?;
    let taille = meta.len();
    let mtime = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    // Même taille et même date de modification : le contenu n'a (très probablement) pas changé.
    if let Some(c) = connu.filter(|c| c.taille == taille && c.mtime == mtime) {
        return Ok((taille, mtime, c.empreinte.clone()));
    }
    Ok((taille, mtime, empreinte(chemin)?))
}

/// Empreinte BLAKE3 du contenu, lue par morceaux de 64 Ko (un gros PDF n'est jamais chargé en entier en mémoire).
pub fn empreinte(chemin: &Path) -> io::Result<String> {
    let mut fichier = File::open(chemin)?;
    let mut hacheur = blake3::Hasher::new();
    let mut tampon = vec![0u8; 64 * 1024];
    loop {
        let lus = fichier.read(&mut tampon)?;
        if lus == 0 {
            break; // fin du fichier
        }
        hacheur.update(&tampon[..lus]);
    }
    Ok(hacheur.finalize().to_hex().to_string())
}

/// Extensions lues par l'app : PDF et images (même liste que EXTENSIONS_IMAGES dans src/features/reader/communs.tsx).
pub const EXTENSIONS: [&str; 7] = ["pdf", "png", "jpg", "jpeg", "webp", "gif", "bmp"];

/// Document lisible par l'app, quelle que soit la casse de l'extension (`.PDF`, `.Jpg`…).
pub fn est_document(nom: &str) -> bool {
    Path::new(nom)
        .extension()
        .map(|e| EXTENSIONS.contains(&e.to_string_lossy().to_lowercase().as_str()))
        .unwrap_or(false)
}

/// Fichiers cachés (`.xxx`) et temporaires d'Office (`~$xxx`) : on les ignore.
fn est_ignore(nom: &str) -> bool {
    nom.starts_with('.') || nom.starts_with("~$")
}

/// "Les tables.pdf" → "Les tables"
fn sans_extension(nom: &str) -> String {
    Path::new(nom).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use tempfile::TempDir;

    /// Crée un fichier (et ses dossiers parents) avec le contenu donné.
    fn ecrire(racine: &Path, chemin: &str, contenu: &str) -> PathBuf {
        let p = racine.join(chemin);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(&p, contenu).unwrap();
        p
    }

    fn scanner_sans_cache(racine: &Path) -> ScanResultat {
        scanner(racine, &[], |_, _| {}).unwrap()
    }

    fn trouver<'a>(r: &'a ScanResultat, chemin: &str) -> &'a FichierScanne {
        r.fichiers.iter().find(|f| f.chemin_relatif == chemin).expect(chemin)
    }

    #[test]
    fn classe_cours_sous_module_et_chapitre() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "SQL/Module 01 - Modélisation/Les tables.pdf", "a");
        let r = scanner_sans_cache(d.path());
        assert_eq!(r.fichiers.len(), 1);
        let f = &r.fichiers[0];
        assert_eq!(f.cours.as_deref(), Some("SQL"));
        assert_eq!(f.sous_module.as_deref(), Some("Module 01 - Modélisation"));
        assert_eq!(f.titre, "Les tables");
        assert_eq!(f.chemin_relatif, "SQL/Module 01 - Modélisation/Les tables.pdf");
    }

    #[test]
    fn pdf_a_la_racine_ou_dans_un_cours_sont_non_classes() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "Mémo Git.pdf", "a");
        ecrire(d.path(), "Java/Intro.pdf", "b");
        let r = scanner_sans_cache(d.path());
        let racine = trouver(&r, "Mémo Git.pdf");
        assert_eq!((racine.cours.as_deref(), racine.sous_module.as_deref()), (None, None));
        let cours = trouver(&r, "Java/Intro.pdf");
        assert_eq!((cours.cours.as_deref(), cours.sous_module.as_deref()), (Some("Java"), None));
    }

    #[test]
    fn niveau_3_rattache_au_sous_module_avec_titre_compose() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "SQL/Module 01/TP/Semaine 1/exo.pdf", "a");
        let r = scanner_sans_cache(d.path());
        let f = trouver(&r, "SQL/Module 01/TP/Semaine 1/exo.pdf");
        assert_eq!(f.sous_module.as_deref(), Some("Module 01"));
        assert_eq!(f.titre, "TP / Semaine 1 / exo");
    }

    #[test]
    fn ignore_non_pdf_caches_et_temporaires_mais_accepte_les_majuscules() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "SQL/M1/notes.txt", "a");
        ecrire(d.path(), "SQL/M1/.cache.pdf", "a");
        ecrire(d.path(), "SQL/M1/~$brouillon.pdf", "a");
        ecrire(d.path(), "SQL/.git/objet.pdf", "a");
        ecrire(d.path(), "SQL/M1/MAJUSCULE.PDF", "a");
        let r = scanner_sans_cache(d.path());
        let chemins: Vec<_> = r.fichiers.iter().map(|f| f.chemin_relatif.as_str()).collect();
        assert_eq!(chemins, vec!["SQL/M1/MAJUSCULE.PDF"]);
        assert_eq!(r.fichiers[0].titre, "MAJUSCULE");
    }

    #[test]
    fn accepte_les_images_et_retire_leur_extension_du_titre() {
        let d = TempDir::new().unwrap();
        for nom in ["schema.png", "photo.JPG", "photo2.jpeg", "carte.webp", "anim.gif", "scan.bmp"] {
            ecrire(d.path(), &format!("SQL/M1/{nom}"), "x");
        }
        ecrire(d.path(), "SQL/M1/vecteur.svg", "x");
        ecrire(d.path(), "SQL/M1/sans_extension", "x");
        let r = scanner_sans_cache(d.path());
        let mut titres: Vec<_> = r.fichiers.iter().map(|f| f.titre.as_str()).collect();
        titres.sort();
        assert_eq!(titres, vec!["anim", "carte", "photo", "photo2", "scan", "schema"]);
    }

    #[test]
    fn meme_contenu_meme_empreinte_contenu_different_empreinte_differente() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "A/M/un.pdf", "identique");
        ecrire(d.path(), "B/M/deux.pdf", "identique");
        ecrire(d.path(), "B/M/trois.pdf", "autre");
        let r = scanner_sans_cache(d.path());
        assert_eq!(trouver(&r, "A/M/un.pdf").empreinte, trouver(&r, "B/M/deux.pdf").empreinte);
        assert_ne!(trouver(&r, "A/M/un.pdf").empreinte, trouver(&r, "B/M/trois.pdf").empreinte);
    }

    #[test]
    fn reutilise_l_empreinte_connue_si_taille_et_date_identiques() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "A/M/un.pdf", "contenu");
        let premier = scanner_sans_cache(d.path());
        let f = &premier.fichiers[0];
        // Fausse empreinte dans le cache : si elle ressort, c'est que le fichier n'a pas été relu.
        let connus = vec![FichierConnu { chemin_relatif: f.chemin_relatif.clone(), taille: f.taille, mtime: f.mtime, empreinte: "CACHE".into() }];
        let r = scanner(d.path(), &connus, |_, _| {}).unwrap();
        assert_eq!(r.fichiers[0].empreinte, "CACHE");
    }

    #[test]
    fn recalcule_l_empreinte_si_la_taille_a_change() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "A/M/un.pdf", "contenu");
        let premier = scanner_sans_cache(d.path());
        let f = &premier.fichiers[0];
        let connus = vec![FichierConnu { chemin_relatif: f.chemin_relatif.clone(), taille: f.taille + 1, mtime: f.mtime, empreinte: "CACHE".into() }];
        let r = scanner(d.path(), &connus, |_, _| {}).unwrap();
        assert_eq!(r.fichiers[0].empreinte, f.empreinte);
    }

    #[test]
    fn signale_la_progression_pour_chaque_fichier() {
        let d = TempDir::new().unwrap();
        ecrire(d.path(), "A/M/un.pdf", "1");
        ecrire(d.path(), "A/M/deux.pdf", "2");
        let mut appels = Vec::new();
        scanner(d.path(), &[], |fait, total| appels.push((fait, total))).unwrap();
        assert_eq!(appels, vec![(1, 2), (2, 2)]);
    }

    #[test]
    fn racine_absente_renvoie_une_erreur_sans_paniquer() {
        let d = TempDir::new().unwrap();
        assert!(scanner(&d.path().join("absent"), &[], |_, _| {}).is_err());
    }

    #[test]
    fn dossier_vide_donne_une_liste_vide() {
        let d = TempDir::new().unwrap();
        fs::create_dir_all(d.path().join("SQL/Module vide")).unwrap();
        assert!(scanner_sans_cache(d.path()).fichiers.is_empty());
    }
}

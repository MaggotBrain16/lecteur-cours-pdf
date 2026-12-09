//! Import manuel : copie des PDF et images choisis dans <racine>/<cours>/<sous-module>.
//! Rangement : déplacement d'une fiche vers un autre dossier (créé si besoin).
//!
//! Garanties :
//! - un fichier existant n'est JAMAIS écrasé ni modifié (`create_new` échoue si le fichier existe) ;
//! - les noms de cours / sous-module viennent de l'utilisateur : ils sont vérifiés avant tout accès disque
//!   (pas de « .. », pas de séparateur, pas de caractère interdit par Windows).

use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io;
use std::path::{Path, PathBuf};

use crate::scan::{empreinte, est_document};

/// Bilan d'un import, affiché à l'utilisateur.
#[derive(Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImportResultat {
    /// Noms des fichiers créés (éventuellement renommés « (2) »).
    pub copies: Vec<String>,
    /// Fichiers déjà présents à l'identique dans le sous-module : rien à faire.
    pub sautes: Vec<String>,
    /// Fichiers refusés ou en échec, avec la raison.
    pub erreurs: Vec<String>,
}

/// Copie chaque PDF de `sources` dans `racine/cours/sous_module` (dossiers créés si besoin).
/// Renvoie une erreur seulement si les noms de dossier sont invalides ; un fichier en échec
/// n'empêche pas les autres d'être copiés.
pub fn importer(racine: &Path, cours: &str, sous_module: &str, sources: &[PathBuf]) -> Result<ImportResultat, String> {
    let cours = nom_valide(cours).ok_or("Nom de cours invalide")?;
    let sous_module = nom_valide(sous_module).ok_or("Nom de sous-module invalide")?;
    let destination = racine.join(cours).join(sous_module);
    fs::create_dir_all(&destination).map_err(|e| format!("Impossible de créer le dossier : {e}"))?;

    let mut resultat = ImportResultat::default();
    for source in sources {
        let nom = source.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        if !est_document(&nom) {
            resultat.erreurs.push(format!("{nom} : ni un PDF ni une image (PNG, JPEG, WebP, GIF, BMP)"));
            continue;
        }
        match copier(source, &destination, &nom) {
            Ok(Some(nom_final)) => resultat.copies.push(nom_final),
            Ok(None) => resultat.sautes.push(nom),
            Err(e) => resultat.erreurs.push(format!("{nom} : {e}")),
        }
    }
    Ok(resultat)
}

/// Copie `source` dans `dossier`. Renvoie le nom créé, ou `None` si un fichier identique existe déjà.
fn copier(source: &Path, dossier: &Path, nom: &str) -> io::Result<Option<String>> {
    // Même nom déjà présent et même contenu : inutile de copier.
    let cible = dossier.join(nom);
    if cible.exists() && empreinte(&cible)? == empreinte(source)? {
        return Ok(None);
    }
    // Sinon on cherche un nom libre : « Nom.pdf », puis « Nom (2).pdf », « Nom (3).pdf »…
    // (l'extension d'origine est gardée : .png, .jpeg…)
    let chemin = Path::new(nom);
    let base = chemin.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let extension = chemin.extension().map(|e| e.to_string_lossy().into_owned()).unwrap_or_default();
    for n in 1.. {
        let candidat = if n == 1 { nom.to_string() } else { format!("{base} ({n}).{extension}") };
        // create_new : échoue si le fichier existe → aucun écrasement possible, même en cas de course.
        match OpenOptions::new().write(true).create_new(true).open(dossier.join(&candidat)) {
            Ok(mut destination) => {
                let copie = io::copy(&mut File::open(source)?, &mut destination);
                if let Err(e) = copie {
                    drop(destination);
                    let _ = fs::remove_file(dossier.join(&candidat)); // pas de fichier à moitié copié
                    return Err(e);
                }
                return Ok(Some(candidat));
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    unreachable!("la boucle `1..` ne se termine que par un return")
}

/// Déplace la fiche `chemin_relatif` (relatif à `racine`, séparateurs « / ») dans le dossier `dossier`
/// (1 à 3 noms sous la racine, ex. ["SQL", "Module 5"] ; créés si besoin). Jamais d'écrasement : « Nom (2).pdf »
/// si le nom est pris. Renvoie le nouveau chemin relatif.
pub fn deplacer(racine: &Path, chemin_relatif: &str, dossier: &[String]) -> Result<String, String> {
    let morceaux: Vec<&str> = chemin_relatif.split('/').collect();
    if !morceaux.iter().all(|m| nom_valide(m).is_some()) {
        return Err("Chemin de fiche invalide".into());
    }
    let source = morceaux.iter().fold(racine.to_path_buf(), |p, m| p.join(m));
    let nom = morceaux[morceaux.len() - 1];
    if !est_document(nom) {
        return Err("Ce fichier n'est pas une fiche".into());
    }
    if !source.is_file() {
        return Err("Fiche introuvable : elle a peut-être déjà été déplacée".into());
    }
    if dossier.is_empty() || dossier.len() > 3 {
        return Err("Dossier de destination invalide".into());
    }
    let mut noms = Vec::new();
    for d in dossier {
        noms.push(nom_valide(d).ok_or_else(|| format!("Nom de dossier invalide : « {d} »"))?.to_string());
    }
    let destination = noms.iter().fold(racine.to_path_buf(), |p, m| p.join(m));
    if source.parent() == Some(destination.as_path()) {
        return Ok(chemin_relatif.to_string()); // déjà rangée là
    }
    fs::create_dir_all(&destination).map_err(|e| format!("Impossible de créer le dossier : {e}"))?;
    let nom_final = nom_libre(&destination, nom);
    fs::rename(&source, destination.join(&nom_final)).map_err(|e| format!("Déplacement impossible : {e}"))?;
    noms.push(nom_final);
    Ok(noms.join("/"))
}

/// Premier nom libre dans `dossier` : « Nom.pdf », puis « Nom (2).pdf », « Nom (3).pdf »…
fn nom_libre(dossier: &Path, nom: &str) -> String {
    let chemin = Path::new(nom);
    let base = chemin.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let extension = chemin.extension().map(|e| e.to_string_lossy().into_owned()).unwrap_or_default();
    (1..)
        .map(|n| if n == 1 { nom.to_string() } else { format!("{base} ({n}).{extension}") })
        .find(|candidat| !dossier.join(candidat).exists())
        .expect("la suite des noms candidats est infinie")
}

/// Nom de dossier acceptable sous Windows, sans possibilité de sortir de la racine. Renvoie le nom nettoyé.
fn nom_valide(nom: &str) -> Option<&str> {
    let nom = nom.trim();
    let interdit = |c: char| matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || c.is_control();
    let ok = !nom.is_empty()
        && nom != "."
        && nom != ".."
        && !nom.ends_with('.') // Windows supprime silencieusement le point final
        && !nom.chars().any(interdit);
    ok.then_some(nom)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    /// Crée un PDF « source » hors de la racine.
    fn source(d: &TempDir, nom: &str, contenu: &str) -> PathBuf {
        let p = d.path().join("sources").join(nom);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(&p, contenu).unwrap();
        p
    }

    fn lire(p: PathBuf) -> String {
        fs::read_to_string(p).unwrap()
    }

    #[test]
    fn copie_plusieurs_pdf_et_cree_les_dossiers() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        let r = importer(&racine, "SQL", "Module 04 - Vues", &[source(&d, "a.pdf", "A"), source(&d, "b.PDF", "B")]).unwrap();
        assert_eq!(r.copies, vec!["a.pdf", "b.PDF"]);
        assert_eq!(lire(racine.join("SQL/Module 04 - Vues/a.pdf")), "A");
    }

    #[test]
    fn saute_un_fichier_identique_deja_present() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M", &[source(&d, "a.pdf", "A")]).unwrap();
        let r = importer(&racine, "SQL", "M", &[source(&d, "a.pdf", "A")]).unwrap();
        assert_eq!(r.sautes, vec!["a.pdf"]);
        assert!(r.copies.is_empty());
    }

    #[test]
    fn renomme_sans_jamais_ecraser_un_fichier_different() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M", &[source(&d, "a.pdf", "ORIGINAL")]).unwrap();
        let r2 = importer(&racine, "SQL", "M", &[source(&d, "a.pdf", "V2")]).unwrap();
        let r3 = importer(&racine, "SQL", "M", &[source(&d, "a.pdf", "V3")]).unwrap();
        assert_eq!(r2.copies, vec!["a (2).pdf"]);
        assert_eq!(r3.copies, vec!["a (3).pdf"]);
        assert_eq!(lire(racine.join("SQL/M/a.pdf")), "ORIGINAL");
        assert_eq!(lire(racine.join("SQL/M/a (3).pdf")), "V3");
    }

    #[test]
    fn importe_les_images_et_garde_leur_extension_en_cas_de_doublon() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M", &[source(&d, "schema.jpeg", "V1")]).unwrap();
        let r = importer(&racine, "SQL", "M", &[source(&d, "schema.jpeg", "V2")]).unwrap();
        assert_eq!(r.copies, vec!["schema (2).jpeg"]);
    }

    #[test]
    fn refuse_les_fichiers_qui_ne_sont_pas_des_pdf() {
        let d = TempDir::new().unwrap();
        let r = importer(&d.path().join("cours"), "SQL", "M", &[source(&d, "notes.txt", "x")]).unwrap();
        assert!(r.copies.is_empty());
        assert_eq!(r.erreurs.len(), 1);
    }

    #[test]
    fn refuse_les_noms_de_dossier_dangereux() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        let pdf = source(&d, "a.pdf", "A");
        for (cours, sm) in [("..", "M"), ("SQL", "../../hors"), ("SQL/Java", "M"), ("", "M"), ("SQL", "  "), ("C:", "M"), ("SQL", "fin.")] {
            assert!(importer(&racine, cours, sm, &[pdf.clone()]).is_err(), "{cours} / {sm} aurait dû être refusé");
        }
        assert!(!d.path().join("hors").exists());
    }

    fn noms(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn deplace_une_fiche_et_cree_le_dossier() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M1", &[source(&d, "a.pdf", "A")]).unwrap();
        let chemin = deplacer(&racine, "SQL/M1/a.pdf", &noms(&["SQL", "Module 5 - Vues"])).unwrap();
        assert_eq!(chemin, "SQL/Module 5 - Vues/a.pdf");
        assert_eq!(lire(racine.join("SQL/Module 5 - Vues/a.pdf")), "A");
        assert!(!racine.join("SQL/M1/a.pdf").exists());
    }

    #[test]
    fn deplacer_n_ecrase_jamais() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M1", &[source(&d, "a.pdf", "UN")]).unwrap();
        importer(&racine, "SQL", "M2", &[source(&d, "a.pdf", "DEUX")]).unwrap();
        assert_eq!(deplacer(&racine, "SQL/M1/a.pdf", &noms(&["SQL", "M2"])).unwrap(), "SQL/M2/a (2).pdf");
        assert_eq!(lire(racine.join("SQL/M2/a.pdf")), "DEUX");
        assert_eq!(lire(racine.join("SQL/M2/a (2).pdf")), "UN");
    }

    #[test]
    fn deplacer_dans_le_meme_dossier_ne_fait_rien() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M1", &[source(&d, "a.pdf", "A")]).unwrap();
        assert_eq!(deplacer(&racine, "SQL/M1/a.pdf", &noms(&["SQL", "M1"])).unwrap(), "SQL/M1/a.pdf");
    }

    #[test]
    fn deplacer_refuse_de_sortir_de_la_racine() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "SQL", "M1", &[source(&d, "a.pdf", "A")]).unwrap();
        fs::write(d.path().join("secret.pdf"), "S").unwrap();
        assert!(deplacer(&racine, "../secret.pdf", &noms(&["SQL"])).is_err());
        assert!(deplacer(&racine, "SQL/M1/a.pdf", &noms(&[".."])).is_err());
        assert!(deplacer(&racine, "SQL/M1/a.pdf", &noms(&["SQL", "../../hors"])).is_err());
        assert!(deplacer(&racine, "SQL/M1/a.pdf", &noms(&["C:"])).is_err());
        assert!(deplacer(&racine, "SQL/M1/a.pdf", &[]).is_err());
        assert!(deplacer(&racine, "SQL/M1/inconnu.pdf", &noms(&["SQL"])).is_err());
        assert!(d.path().join("secret.pdf").exists());
        assert!(racine.join("SQL/M1/a.pdf").exists());
    }

    #[test]
    fn deplacer_refuse_ce_qui_n_est_pas_une_fiche() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        fs::create_dir_all(racine.join("SQL")).unwrap();
        fs::write(racine.join("SQL/notes.txt"), "x").unwrap();
        assert!(deplacer(&racine, "SQL/notes.txt", &noms(&["Java"])).is_err());
    }

    #[test]
    fn nettoie_les_espaces_autour_des_noms() {
        let d = TempDir::new().unwrap();
        let racine = d.path().join("cours");
        importer(&racine, "  SQL ", " M ", &[source(&d, "a.pdf", "A")]).unwrap();
        assert!(racine.join("SQL/M/a.pdf").exists());
    }
}

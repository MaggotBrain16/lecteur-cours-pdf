//! Partage Wi-Fi avec l'app mobile.
//!
//! Un petit serveur HTTP (tiny_http) écoute sur le réseau local quand l'utilisateur l'active dans Réglages.
//! Il ne fait que LIRE le dossier des cours :
//!   GET /api/info              → nom de l'app (sert à tester la connexion)
//!   GET /api/manifeste         → liste des documents (même format que scan_root)
//!   GET /api/fichier/<empreinte> → contenu d'un document
//! Chaque requête doit porter le code de partage dans l'en-tête `X-Code` (affiché en QR code dans Réglages).
//! Les fichiers sont demandés par empreinte, jamais par chemin : impossible de sortir du dossier des cours.

use crate::scan::{self, FichierConnu, FichierScanne};
use serde::Serialize;
use std::collections::HashMap;
use std::fs::File;
use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use tiny_http::{Header, Request, Response, Server};

/// Port fixe : le téléphone garde la même adresse d'une session à l'autre.
pub const PORT: u16 = 47823;

/// Requêtes traitées en même temps, au plus : un appareil du réseau ne peut pas saturer le PC de fils.
const REQUETES_MAX: usize = 16;

/// Ce que Réglages affiche (et met dans le QR code).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoPartage {
    /// Ex. "http://192.168.1.20:47823".
    pub url: String,
    pub code: String,
}

/// Serveur en cours d'exécution (un seul à la fois).
#[derive(Default)]
pub struct EtatPartage {
    serveur: Mutex<Option<Arc<Server>>>,
}

/// Dernier scan, partagé entre les requêtes : cache des empreintes + table empreinte → chemin.
#[derive(Default)]
struct Catalogue {
    fichiers: Vec<FichierScanne>,
    par_empreinte: HashMap<String, String>,
}

impl EtatPartage {
    /// Démarre (ou redémarre) le serveur sur `racine`, protégé par `code`.
    pub fn demarrer(&self, racine: PathBuf, code: String) -> Result<InfoPartage, String> {
        self.arreter();
        let serveur = Arc::new(ouvrir_port()?);
        *self.serveur.lock().unwrap() = Some(serveur.clone());

        let catalogue = Arc::new(Mutex::new(Catalogue::default()));
        let code_attendu = code.clone();
        let en_cours = Arc::new(AtomicUsize::new(0));
        thread::spawn(move || {
            // S'arrête quand `unblock()` est appelé (voir `arreter`).
            for requete in serveur.incoming_requests() {
                if en_cours.fetch_add(1, Ordering::SeqCst) >= REQUETES_MAX {
                    en_cours.fetch_sub(1, Ordering::SeqCst);
                    let _ = requete.respond(texte(503, "PC occupé, réessaie dans un instant"));
                    continue;
                }
                let racine = racine.clone();
                let catalogue = catalogue.clone();
                let code = code_attendu.clone();
                let en_cours = en_cours.clone();
                // Un fil par requête : un gros téléchargement ne bloque pas les autres.
                thread::spawn(move || {
                    repondre(requete, &racine, &code, &catalogue);
                    en_cours.fetch_sub(1, Ordering::SeqCst);
                });
            }
        });

        Ok(InfoPartage { url: format!("http://{}:{PORT}", adresse_locale()), code })
    }

    pub fn arreter(&self) {
        if let Some(serveur) = self.serveur.lock().unwrap().take() {
            serveur.unblock();
        }
    }
}

/// Ouvre le port, en réessayant un instant : juste après `arreter`, l'ancien serveur peut encore le tenir.
fn ouvrir_port() -> Result<Server, String> {
    let mut derniere_erreur = String::new();
    for _ in 0..20 {
        match Server::http(SocketAddr::from(([0, 0, 0, 0], PORT))) {
            Ok(serveur) => return Ok(serveur),
            Err(e) => derniere_erreur = e.to_string(),
        }
        thread::sleep(std::time::Duration::from_millis(100));
    }
    Err(format!("Impossible d'ouvrir le port {PORT} : {derniere_erreur}"))
}

/// Adresse IP du PC sur le réseau local (celle que le téléphone doit joindre).
fn adresse_locale() -> IpAddr {
    local_ip_address::local_ip().unwrap_or(IpAddr::from([127, 0, 0, 1]))
}

fn repondre(requete: Request, racine: &Path, code: &str, catalogue: &Mutex<Catalogue>) {
    let autorise = requete
        .headers()
        .iter()
        .any(|h| h.field.equiv("X-Code") && egaux_en_temps_constant(h.value.as_str().as_bytes(), code.as_bytes()));
    if !autorise {
        let _ = requete.respond(texte(401, "Code de partage invalide"));
        return;
    }

    let url = requete.url().split('?').next().unwrap_or("").to_string();
    let resultat = match url.as_str() {
        "/api/info" => requete.respond(json(200, &serde_json::json!({ "app": "Révisions", "version": env!("CARGO_PKG_VERSION") }))),
        "/api/manifeste" => match rescanner(racine, catalogue) {
            Ok(fichiers) => requete.respond(json(200, &serde_json::json!({ "fichiers": fichiers }))),
            Err(e) => requete.respond(texte(500, &format!("Dossier illisible : {e}"))),
        },
        _ => match url.strip_prefix("/api/fichier/") {
            Some(empreinte) => envoyer_fichier(requete, racine, empreinte, catalogue),
            None => requete.respond(texte(404, "Introuvable")),
        },
    };
    // Le téléphone a coupé la connexion : rien à faire.
    let _ = resultat;
}

/// Comparaison du code qui prend le même temps quel que soit le premier caractère faux : le temps de réponse ne
/// renseigne pas sur le code.
fn egaux_en_temps_constant(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |diff, (x, y)| diff | (x ^ y)) == 0
}

/// Rescanne le dossier (les empreintes des fichiers inchangés sont réutilisées) et met le catalogue à jour.
fn rescanner(racine: &Path, catalogue: &Mutex<Catalogue>) -> std::io::Result<Vec<FichierScanne>> {
    let connus: Vec<FichierConnu> = catalogue
        .lock()
        .unwrap()
        .fichiers
        .iter()
        .map(|f| FichierConnu { chemin_relatif: f.chemin_relatif.clone(), taille: f.taille, mtime: f.mtime, empreinte: f.empreinte.clone() })
        .collect();
    let resultat = scan::scanner(racine, &connus, |_, _| {})?;
    let mut c = catalogue.lock().unwrap();
    c.par_empreinte = resultat.fichiers.iter().map(|f| (f.empreinte.clone(), f.chemin_relatif.clone())).collect();
    c.fichiers = resultat.fichiers.clone();
    Ok(resultat.fichiers)
}

fn envoyer_fichier(requete: Request, racine: &Path, empreinte: &str, catalogue: &Mutex<Catalogue>) -> std::io::Result<()> {
    // Seules les empreintes du dernier manifeste sont servies.
    let chemin = catalogue.lock().unwrap().par_empreinte.get(empreinte).cloned();
    let Some(chemin) = chemin else {
        return requete.respond(texte(404, "Fichier inconnu : redemande le manifeste"));
    };
    match File::open(racine.join(&chemin)) {
        Ok(fichier) => requete.respond(Response::from_file(fichier).with_header(entete("Content-Type", "application/octet-stream"))),
        Err(e) => requete.respond(texte(404, &format!("{chemin} : {e}"))),
    }
}

fn entete(nom: &str, valeur: &str) -> Header {
    Header::from_bytes(nom.as_bytes(), valeur.as_bytes()).expect("en-tête valide")
}

fn texte(statut: u16, message: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(message)
        .with_status_code(statut)
        .with_header(entete("Content-Type", "text/plain; charset=utf-8"))
}

fn json(statut: u16, valeur: &serde_json::Value) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(valeur.to_string())
        .with_status_code(statut)
        .with_header(entete("Content-Type", "application/json; charset=utf-8"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use tempfile::TempDir;

    /// Requête HTTP minimale (pas de dépendance client) : renvoie le statut et le corps.
    fn get(chemin: &str, code: &str) -> (u16, String) {
        let mut flux = TcpStream::connect(("127.0.0.1", PORT)).unwrap();
        write!(flux, "GET {chemin} HTTP/1.1\r\nHost: x\r\nX-Code: {code}\r\nConnection: close\r\n\r\n").unwrap();
        // Délai de garde : si le serveur gardait la connexion ouverte, le test échouerait au lieu de bloquer.
        flux.set_read_timeout(Some(std::time::Duration::from_secs(5))).unwrap();
        let mut octets = Vec::new();
        let _ = flux.read_to_end(&mut octets); // les octets déjà reçus restent dans `octets`
        let reponse = String::from_utf8_lossy(&octets).into_owned();
        let statut = reponse[9..12].parse().unwrap();
        let corps = reponse.split("\r\n\r\n").nth(1).unwrap_or("").to_string();
        (statut, corps)
    }

    #[test]
    fn sert_le_manifeste_et_les_fichiers_avec_le_bon_code_seulement() {
        let d = TempDir::new().unwrap();
        fs::create_dir_all(d.path().join("SQL/M1")).unwrap();
        fs::write(d.path().join("SQL/M1/a.pdf"), "contenu").unwrap();
        let etat = EtatPartage::default();
        etat.demarrer(d.path().to_path_buf(), "secret".into()).unwrap();

        assert_eq!(get("/api/info", "mauvais").0, 401);
        assert_eq!(get("/api/info", "secreT").0, 401);
        assert_eq!(get("/api/info", "secret").0, 200);
        let (statut, corps) = get("/api/manifeste", "secret");
        assert_eq!(statut, 200);
        assert!(corps.contains("\"cheminRelatif\":\"SQL/M1/a.pdf\""));

        let empreinte = scan::empreinte(&d.path().join("SQL/M1/a.pdf")).unwrap();
        assert_eq!(get(&format!("/api/fichier/{empreinte}"), "secret"), (200, "contenu".into()));
        assert_eq!(get("/api/fichier/../../etc/passwd", "secret").0, 404);
        etat.arreter();
    }
}

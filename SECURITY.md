# Sécurité

## Signaler une faille

Ouvre une [alerte de sécurité privée](https://github.com/MaggotBrain16/lecteur-cours-pdf/security/advisories/new)
plutôt qu'une issue publique.

## Ce que fait l'app

- **Hors ligne.** Aucune donnée ne quitte le PC, sauf si tu actives le partage Wi-Fi.
- **Partage Wi-Fi (Réglages › Téléphone).** Petit serveur HTTP sur le réseau local, en **lecture seule** :
  - chaque requête doit porter le code de partage (12 caractères aléatoires, comparé en temps constant) ;
  - les fichiers sont demandés par empreinte, jamais par chemin : rien hors du dossier des cours n'est lisible ;
  - 16 requêtes simultanées au plus ;
  - le trafic n'est pas chiffré (HTTP) : n'active le partage que sur un réseau de confiance (chez toi), et change
    le code si tu l'as montré à quelqu'un.
- **PDF.** pdf.js à jour (v6, sans `eval`) et CSP stricte sans `unsafe-eval` : un PDF ne peut pas exécuter de code.
- **Fichiers.** L'app ne peut écrire que dans son dossier de miniatures (permissions Tauri).

## Audit des dépendances

Le workflow `Sécurité` lance `npm audit` et `cargo audit` à chaque push et chaque lundi, et Dependabot propose les
mises à jour. Avis Rust ignorés, faute de correctif applicable :

| Avis | Pourquoi il est ignoré |
|------|------------------------|
| RUSTSEC-2023-0071 (`rsa`) | Tiré par le pilote MySQL de sqlx, jamais utilisé (l'app n'utilise que SQLite). |
| RUSTSEC-2024-0429 (`glib`) | Utilisé seulement sous Linux ; l'app est livrée pour Windows. |

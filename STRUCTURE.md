# Structure du projet

> Tenu à jour à chaque fonctionnalité. Décrit le rôle de chaque dossier et fichier important.

```
MY_COURSES/
├── docs/                         Conception validée (étapes 1 à 3)
│   ├── 01-specification-technique.md   Architecture, librairies, stratégies scan / indexation / surveillance
│   └── 02-modele-donnees.md            Schéma SQLite, diagramme de classes, diagrammes d'activité
├── index.html                    Page HTML hôte chargée par la fenêtre Tauri
├── package.json                  Dépendances et scripts front (Vite, React, plugins Tauri)
├── tsconfig*.json                Configuration TypeScript
├── vite.config.ts                Configuration du serveur de dev / build front
├── src/                          Front React + TypeScript
│   ├── main.tsx                  Monte React dans la page
│   ├── App.tsx                   Composant racine
│   ├── db/                       Accès à la base (tout le SQL de l'app est ici)
│   │   ├── client.ts             Connexion unique à SQLite (plugin-sql) + helper `parLots` (requêtes groupées)
│   │   ├── chapitres.ts          Lecture des chapitres et application d'une réconciliation (cours, sous-modules, chapitres)
│   │   └── parametres.ts         Réglages clé / valeur (racine, thème)
│   ├── features/                 Une fonctionnalité = un dossier
│   │   └── sync/                 Synchronisation dossier ↔ base
│   │       ├── types.ts          Types échangés avec la commande Rust scan_root
│   │       ├── reconciliation.ts Compare base et disque → changements (fonction pure, testée)
│   │       └── synchro.ts        Orchestration : scan → réconciliation → base, puis surveillance du dossier
│   └── shared/                   Code commun sans dépendance à l'interface (chaque module a son *.test.ts)
│       ├── nommage.ts            Libellés affichés (préfixe « Module 03 - » masqué) et ordre de tri
│       ├── couleurs.ts           Palette pastel des cours
│       └── fileUnique.ts         Exécute une tâche sans chevauchement, regroupe les demandes en rafale
└── src-tauri/                    Back Rust (Tauri v2)
    ├── Cargo.toml                Dépendances Rust (tauri, plugins sql / fs / dialog, blake3 ; tempfile pour les tests)
    ├── tauri.conf.json           Fenêtre, CSP (100 % hors ligne), packaging
    ├── capabilities/default.json Permissions accordées au front
    ├── migrations/001_schema.sql Schéma SQLite initial (tables + FTS5), joué au premier lancement
    └── src/
        ├── main.rs               Lance l'application (ne contient que l'appel à lib.rs)
        ├── lib.rs                Enregistre les plugins et les commandes Tauri (scan_root, allow_root)
        └── scan.rs               Parcours du dossier racine + empreintes BLAKE3 (+ tests unitaires)
```

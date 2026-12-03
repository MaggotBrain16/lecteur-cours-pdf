# Structure du projet

> Tenu à jour à chaque fonctionnalité. Décrit le rôle de chaque dossier et fichier important.

```
MY_COURSES/
├── README.md                     Téléchargement, fonctionnalités, développement, architecture
├── CHANGELOG.md                  Historique des versions
├── .gitattributes                Fins de ligne normalisées (LF) dans le dépôt
├── docs/                         Conception et documentation
│   ├── GUIDE-UTILISATEUR.md            Guide d'utilisation de l'app
│   ├── 01-specification-technique.md   Architecture, librairies, stratégies scan / indexation / surveillance
│   └── 02-modele-donnees.md            Schéma SQLite, diagramme de classes, diagrammes d'activité
├── index.html                    Page HTML hôte chargée par la fenêtre Tauri
├── package.json                  Dépendances et scripts front (Vite, React, plugins Tauri)
├── tsconfig*.json                Configuration TypeScript
├── vite.config.ts                Configuration du serveur de dev / build front
├── src/                          Front React + TypeScript
│   ├── main.tsx                  Monte React dans la page (routeur, polices embarquées, thème)
│   ├── App.tsx                   Routes (routeur « data », transitions entre écrans) et choix de l'écran
│   ├── app/                      Ossature de l'interface
│   │   ├── BibliothequeContext.tsx  État global : dossier, arbre, synchro, thème
│   │   ├── FiletErreur.tsx       Filet de sécurité : un écran qui plante affiche un message, pas une page blanche
│   │   ├── Layout.tsx / .module.css Barre latérale (tiroir sous 900 px) + barre du haut avec fil d'Ariane
│   │   ├── theme.css             Couleurs (clair / sombre) et briques communes (.btn, .chip, .piste, .mk…)
│   │   └── theme.ts              Thème clair / sombre / système, mémorisé
│   ├── db/                       Accès à la base (tout le SQL de l'app est ici)
│   │   ├── client.ts             Connexion unique à SQLite (plugin-sql) + helper `parLots` (requêtes groupées)
│   │   ├── bibliotheque.ts       Lecture de toute la bibliothèque en une requête
│   │   ├── chapitres.ts          Lecture des chapitres et application d'une réconciliation (cours, sous-modules, chapitres)
│   │   ├── cours.ts              Couleur d'un cours, ordre manuel (cours, sous-modules, chapitres)
│   │   ├── progression.ts        Statut, dernière page, dernière ouverture, favoris
│   │   ├── recherche.ts          Recherche FTS5 (snippet, classement bm25, filtre par cours)
│   │   ├── texte.ts              Texte FTS5 : file d'indexation, enregistrement, ré-indexation
│   │   └── parametres.ts         Réglages clé / valeur (racine, thème)
│   ├── features/                 Une fonctionnalité = un dossier
│   │   ├── library/              Bibliothèque
│   │   │   ├── arbre.ts          Lignes de la base → arbre trié + progression, voisins, récents (pur, testé)
│   │   │   ├── Accueil.tsx       Reprendre la lecture, cours, favoris, signalement « Non classé »
│   │   │   ├── PageCours.tsx     Sous-modules dépliables, chapitres, statut, favori
│   │   │   ├── ListeChapitres.tsx Liste Favoris / À revoir
│   │   │   ├── ArbreLateral.tsx  Arbre de navigation de la barre latérale
│   │   │   └── Bienvenue.tsx     Premier lancement / dossier introuvable
│   │   ├── importer/Import.tsx   Import : bouton ou glisser-déposer → choix cours / sous-module → copie (Rust)
│   │   ├── reader/               Lecteur PDF
│   │   │   ├── Lecteur.tsx       Aiguillage PDF / image + vue PDF : pdf.js, zoom, deux pages, aller à la page, dernière page
│   │   │   ├── VueImage.tsx      Vue d'un chapitre image (PNG, JPEG, WebP, GIF, BMP) : zoom, chapitres voisins
│   │   │   ├── communs.tsx       En-tête (statut, favori), boutons chapitre précédent / suivant, détection image
│   │   │   ├── BarreRecherche.tsx Recherche dans le chapitre (Ctrl+F)
│   │   │   └── visionneuse.ts    Import du composant PDFViewer de pdf.js (après la préparation de pdf.js)
│   │   ├── search/               Recherche plein texte
│   │   │   ├── Palette.tsx       Palette Ctrl+K : titres + texte des PDF, filtre par cours, ouverture à la page
│   │   │   ├── requete.ts        Requête FTS5 sûre, recherche dans les titres, découpage des extraits (pur, testé)
│   │   │   ├── indexeur.ts       Indexation en tâche de fond : texte page par page (FTS5) + miniature
│   │   │   └── miniatures.ts     Miniatures WebP de la page 1 (dossier de données de l'app, protocole asset)
│   │   ├── partage/              Partage Wi-Fi avec l'app mobile
│   │   │   ├── partage.ts        Démarrage / arrêt du serveur Rust, code d'accès mémorisé, contenu du QR code
│   │   │   └── SectionTelephone.tsx Réglages › Téléphone : activer, QR code, changer le code
│   │   ├── settings/Reglages.tsx Dossier, ré-indexation, thème, couleur des cours
│   │   └── sync/                 Synchronisation dossier ↔ base
│   │       ├── types.ts          Types échangés avec la commande Rust scan_root
│   │       ├── reconciliation.ts Compare base et disque → changements (fonction pure, testée)
│   │       └── synchro.ts        Orchestration : scan → réconciliation → base, puis surveillance du dossier
│   └── shared/                   Code commun sans dépendance à l'interface (chaque module a son *.test.ts)
│       ├── nommage.ts            Libellés affichés (préfixe « Module 03 - » masqué) et ordre de tri
│       ├── couleurs.ts           Palette pastel des cours
│       ├── ui.tsx                Petits composants : Icone, Piste, ChipStatut, Surligne, Miniature
│       ├── Triable.tsx           Liste réordonnable (dnd-kit) : souris + clavier, annonces lecteur d'écran
│       ├── pdf.ts                Préparation de pdf.js (worker local, globalThis.pdfjsLib)
│       └── fileUnique.ts         Exécute une tâche sans chevauchement, regroupe les demandes en rafale
└── src-tauri/                    Back Rust (Tauri v2)
    ├── Cargo.toml                Dépendances Rust (tauri, plugins sql / fs / dialog, blake3 ; tempfile pour les tests)
    ├── tauri.conf.json           Fenêtre, CSP (100 % hors ligne), installeur NSIS en français
    ├── icons/                    Icônes de l'app (générées depuis source.svg avec « npx tauri icon »)
    ├── capabilities/default.json Permissions accordées au front
    ├── migrations/001_schema.sql Schéma SQLite initial (tables + FTS5), joué au premier lancement
    └── src/
        ├── main.rs               Lance l'application (ne contient que l'appel à lib.rs)
        ├── lib.rs                Enregistre les plugins et les commandes Tauri (scan_root, import_pdfs, allow_root)
        ├── partage.rs            Serveur HTTP du partage Wi-Fi (tiny_http) : manifeste + fichiers par empreinte (+ test)
        ├── import.rs             Copie des PDF importés : noms vérifiés, jamais d'écrasement (+ tests)
        └── scan.rs               Parcours du dossier racine + empreintes BLAKE3 (+ tests unitaires)
```

# Révisions

Application de bureau (Windows) pour lire et réviser ses fiches de cours PDF et images
(PNG, JPEG, WebP, GIF, BMP), 100 % hors ligne.
Bibliothèque en trois niveaux (cours › sous-modules › chapitres), lecteur intégré, progression,
favoris et recherche plein texte dans les PDF.

## Organisation attendue des cours

```
Mes cours/                       ← dossier choisi au premier lancement
├── SQL/                         ← cours
│   ├── Module 01 - Modélisation/   ← sous-module
│   │   └── Les tables.pdf          ← chapitre
│   └── Module 03 - DDL/
│       ├── Les index.pdf
│       └── TP/exo.pdf          ← plus profond : rattaché au sous-module (« TP / exo »)
└── Java/
    └── Intro.pdf               ← sans sous-module : rangé dans « Non classé » et signalé
```

- Un préfixe numéroté (`Module 03 - `, `01. `…) sert au tri puis est masqué à l'affichage.
- L'ordre peut être changé par glisser-déposer : il est enregistré dans l'app, les fichiers ne sont pas renommés.
- L'app ne modifie **jamais** un PDF. Seul l'import écrit dans le dossier, et uniquement de nouveaux fichiers.

## Prérequis (développement)

| Outil | Version | Vérifier |
|---|---|---|
| Node.js | 20 ou plus | `node -v` |
| Rust (toolchain `stable-x86_64-pc-windows-msvc`) | 1.80 ou plus | `rustc --version` |
| Visual Studio Build Tools, charge « Développement Desktop en C++ » | 2022 ou plus | requis par Rust sous Windows |
| WebView2 | déjà inclus dans Windows 11 | — |

Guide officiel si besoin : https://tauri.app/start/prerequisites/

## Installation

```bash
git clone <adresse-du-depot> revisions
cd revisions
npm install
```

## Lancer en développement

```bash
npm run tauri dev
```

La première compilation Rust prend quelques minutes ; ensuite, les changements du front sont rechargés à chaud
et ceux du back Rust relancent l'app automatiquement.

## Tests

```bash
npm test                       # Vitest : nommage, tri, réconciliation, arbre, recherche (38 tests)
cd src-tauri && cargo test     # Rust : scan du dossier, empreintes, import (16 tests)
npx tsc --noEmit               # vérification des types TypeScript
```

## Construire l'installeur Windows

```bash
npm run tauri build
```

Les installeurs sont produits dans `src-tauri/target/release/bundle/` :

- `nsis/Révisions_0.1.0_x64-setup.exe` : installeur classique (recommandé) ;
- `msi/Révisions_0.1.0_x64_en-US.msi` : paquet MSI (déploiement géré).

La première construction télécharge les outils NSIS / WiX (connexion requise une fois) ; l'app produite, elle, fonctionne hors ligne.

L'exécutable seul est aussi disponible : `src-tauri/target/release/revisions.exe`.

## Où sont les données de l'app ?

| Donnée | Emplacement |
|---|---|
| Base SQLite (bibliothèque, progression, favoris, texte indexé, réglages) | `%APPDATA%\com.revisions.app\revisions.db` |
| Miniatures (page 1 de chaque PDF) | `%LOCALAPPDATA%\com.revisions.app\miniatures\` |

Supprimer ces deux éléments remet l'app à zéro (les PDF ne sont pas touchés).

## Raccourcis

| Où | Raccourci | Action |
|---|---|---|
| Partout | `Ctrl` + `K` | Palette de recherche (titres et texte des PDF) |
| Lecteur | `Ctrl` + `F` | Rechercher dans le chapitre (`Entrée` / `Maj` + `Entrée` : suivant / précédent) |
| Lecteur | `←` `→` | Page précédente / suivante |
| Lecteur | `Ctrl` + molette, `Ctrl` + `+` / `-` | Zoom |
| Listes | `Tab` jusqu'à ⠿, `Espace`, flèches, `Espace` | Réordonner au clavier |
| Petite fenêtre | `Échap` | Fermer la barre latérale |

## Architecture

**Monolithe modulaire découpé par fonctionnalité**, avec un back Rust volontairement fin.
La conception complète est dans `docs/` et l'arborescence commentée dans [`STRUCTURE.md`](STRUCTURE.md).

```
React (src/)                                    Rust (src-tauri/)
features/sync      surveillance → scan ──────►  scan_root   : parcours + empreintes BLAKE3
                   → réconciliation (pure)
features/importer  ───────────────────────────►  import_pdfs : copie sans écrasement
features/search    indexation pdf.js → FTS5      allow_root  : accès en lecture au dossier
features/library, reader, settings
db/                tout le SQL (plugin-sql) ──►  SQLite + FTS5 (migrations en Rust)
```

Pourquoi ce découpage :

- **Rust ne garde aucun état** : il répond à « qu'y a-t-il sur le disque ? » et « copie ces fichiers ».
  Ses fonctions sont pures, donc testables sans lancer l'app. La base n'a qu'un seul propriétaire, le front.
- **Un dossier par fonctionnalité** (`features/…`) : tout ce qui concerne la recherche est au même endroit, et une
  fonctionnalité s'ajoute sans toucher aux autres. Pas de couches génériques (Redux, services abstraits) : inutile
  pour une app locale mono-utilisateur d'une dizaine d'écrans.
- **La logique délicate est en fonctions pures** (`reconciliation.ts`, `arbre.ts`, `nommage.ts`, `requete.ts`,
  `scan.rs`, `import.rs`) : c'est elle qui est testée. Les composants React ne font qu'afficher.
- **Identité par empreinte** : progression, favoris et texte indexé sont liés au contenu (hash BLAKE3), pas au chemin.
  Renommer, déplacer ou ré-importer un PDF ne fait rien perdre.

## Limites connues

- Images et PDF scannés : lisibles, mais leur contenu n'est pas cherchable (pas d'OCR) ; on les retrouve par leur titre.
- Renommer un **dossier** de cours ou de sous-module lui fait perdre son ordre manuel (ses chapitres gardent tout).
- La surveillance du dossier a été validée sur disque local ; sur un dossier OneDrive ou réseau, les événements
  peuvent arriver en retard. Relancer l'app force une synchronisation complète.

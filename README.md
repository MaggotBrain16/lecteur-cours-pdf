<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="128" alt="Icône de Révisions">
</p>

<h1 align="center">Révisions</h1>

<p align="center">
  Application de bureau Windows pour lire et réviser ses fiches de cours <strong>PDF et images</strong>.<br>
  Bibliothèque en trois niveaux, lecteur intégré, progression, favoris et recherche dans le texte des PDF.<br>
  <strong>100 % hors ligne</strong> — tes fichiers ne quittent jamais ton ordinateur.
</p>

<p align="center">
  <a href="https://github.com/MaggotBrain16/lecteur-cours-pdf/releases/latest/download/Revisions_1.1.0_x64-setup.exe"><strong>⬇ Télécharger pour Windows (v1.1.0)</strong></a>
  ·
  <a href="https://github.com/MaggotBrain16/lecteur-cours-pdf/releases">Toutes les versions</a>
  ·
  <a href="docs/GUIDE-UTILISATEUR.md">Guide d'utilisation</a>
</p>

---

## Installer

1. Télécharge **`Revisions_1.1.0_x64-setup.exe`** depuis la [page Releases](https://github.com/MaggotBrain16/lecteur-cours-pdf/releases/latest).
2. Lance-le. L'installation se fait pour ton compte Windows uniquement : aucun droit administrateur n'est demandé.
3. Windows peut afficher **« Windows a protégé votre ordinateur »** : l'installeur n'est pas signé par un certificat
   payant, ce qui est normal pour un projet étudiant. Clique sur **Informations complémentaires**, puis
   **Exécuter quand même**.
4. Au premier lancement, choisis le dossier qui contient tes cours.

Configuration requise : Windows 10 ou 11 (64 bits). WebView2 est déjà présent sur Windows 11 ; sur Windows 10,
l'installeur le télécharge si besoin.

Pour désinstaller : *Paramètres Windows › Applications › Révisions › Désinstaller*.

## Fonctionnalités

| | |
|---|---|
| **Bibliothèque** | Cours › sous-modules › chapitres, lus directement depuis tes dossiers. Progression par cours et par sous-module, couleur par cours, « Reprendre la lecture », favoris, « À revoir ». |
| **Synchronisation** | L'app surveille ton dossier : ajoute, renomme ou déplace un fichier, elle se met à jour toute seule. Progression et favoris suivent le fichier, même renommé. |
| **Lecteur** | PDF net (même avec la mise à l'échelle Windows), zoom, deux pages côte à côte, aller à une page, Ctrl+F, dernière page mémorisée. Images PNG, JPEG, WebP, GIF, BMP. |
| **Recherche** | Ctrl+K : titres et **texte des PDF**, avec l'extrait et la page ; un clic ouvre le chapitre à la bonne page. |
| **Import** | Glisse des fichiers sur la fenêtre ou clique sur *Importer* : ils sont copiés dans le bon dossier, sans jamais rien écraser. |
| **Téléphone** | Réglages › Téléphone : partage Wi-Fi (lecture seule, protégé par un code) avec l'app mobile Révisions, qui récupère tes cours en scannant un QR code. |
| **Confort** | Thème clair / sombre / Windows, réordonnancement par glisser-déposer (souris ou clavier), fenêtre redimensionnable, navigation au clavier. |

Le détail est dans le **[guide d'utilisation](docs/GUIDE-UTILISATEUR.md)**.

## Organisation attendue des cours

```
Mes cours/                          ← dossier choisi au premier lancement
├── SQL/                            ← cours
│   ├── Module 01 - Modélisation/   ← sous-module
│   │   ├── Les tables.pdf          ← chapitre
│   │   └── Schéma.png              ← une image est aussi un chapitre
│   └── Module 03 - DDL/
│       ├── Les index.pdf
│       └── TP/exo.pdf              ← plus profond : rattaché au sous-module (« TP / exo »)
└── Java/
    └── Intro.pdf                   ← sans sous-module : rangé dans « Non classé » et signalé
```

- Un préfixe numéroté (`Module 03 - `, `01. `…) sert au tri puis est masqué ; les `_` deviennent des espaces.
- L'ordre se change par glisser-déposer : il est enregistré dans l'app, les fichiers ne sont pas renommés.
- L'app ne modifie **jamais** tes fichiers. Seul l'import écrit dans le dossier, et uniquement de nouveaux fichiers.

---

## Développement

### Prérequis

| Outil | Version | Vérifier |
|---|---|---|
| Node.js | 20 ou plus | `node -v` |
| Rust (toolchain `stable-x86_64-pc-windows-msvc`) | 1.80 ou plus | `rustc --version` |
| Visual Studio Build Tools, charge « Développement Desktop en C++ » | 2022 ou plus | requis par Rust sous Windows |

Guide officiel si besoin : https://tauri.app/start/prerequisites/

### Installer et lancer

```bash
git clone https://github.com/MaggotBrain16/lecteur-cours-pdf.git
cd lecteur-cours-pdf
npm install
npm run tauri dev
```

La première compilation Rust prend quelques minutes ; ensuite le front est rechargé à chaud et le back Rust
relance l'app automatiquement.

### Tests

```bash
npm test                       # Vitest : nommage, tri, réconciliation, arbre, recherche, listes (43 tests)
cd src-tauri && cargo test     # Rust : scan du dossier, empreintes, import (18 tests)
npx tsc --noEmit               # vérification des types TypeScript
```

### Construire l'installeur

```bash
npm run tauri build
```

Résultat : `src-tauri/target/release/bundle/nsis/Révisions_<version>_x64-setup.exe`.
La première construction télécharge les outils NSIS (connexion requise une fois) ; l'app produite fonctionne hors ligne.

Icône : `src-tauri/icons/source.svg`, puis `npx tauri icon src-tauri/icons/source.svg` pour régénérer toutes les tailles.

### Données de l'app

| Donnée | Emplacement |
|---|---|
| Base SQLite (bibliothèque, progression, favoris, texte indexé, réglages) | `%APPDATA%\com.revisions.app\revisions.db` |
| Miniatures (page 1 de chaque fichier) | `%LOCALAPPDATA%\com.revisions.app\miniatures\` |

Supprimer ces deux éléments remet l'app à zéro (les fichiers de cours ne sont pas touchés).

### Stack

Tauri v2 (Rust) · React 19 · TypeScript · Vite · pdf.js · SQLite + FTS5 (`tauri-plugin-sql`) · `tauri-plugin-fs`
(surveillance) · `tauri-plugin-dialog` · CSS Modules · dnd-kit · Vitest.

## Architecture

**Monolithe modulaire découpé par fonctionnalité**, avec un back Rust volontairement fin.
La conception complète est dans [`docs/`](docs/) et l'arborescence commentée dans [`STRUCTURE.md`](STRUCTURE.md).

```
React (src/)                                    Rust (src-tauri/)
features/sync      surveillance → scan ──────►  scan_root   : parcours + empreintes BLAKE3
                   → réconciliation (pure)
features/importer  ───────────────────────────►  import_pdfs : copie sans écrasement
features/search    indexation pdf.js → FTS5      allow_root  : accès en lecture au dossier
features/library, reader, settings
db/                tout le SQL (plugin-sql) ──►  SQLite + FTS5 (migrations en Rust)
```

- **Rust ne garde aucun état** : il répond à « qu'y a-t-il sur le disque ? » et « copie ces fichiers ».
  Ses fonctions sont pures, donc testables sans lancer l'app. La base n'a qu'un seul propriétaire : le front.
- **Un dossier par fonctionnalité** (`features/…`) : une fonctionnalité s'ajoute sans toucher aux autres.
  Pas de couches génériques (Redux, services abstraits) : inutile pour une app locale d'une dizaine d'écrans.
- **La logique délicate est en fonctions pures** (`reconciliation.ts`, `arbre.ts`, `nommage.ts`, `requete.ts`,
  `scan.rs`, `import.rs`) : c'est elle qui est testée. Les composants React ne font qu'afficher.
- **Identité par empreinte** : progression, favoris et texte indexé sont liés au contenu (hash BLAKE3), pas au
  chemin. Renommer, déplacer ou ré-importer un fichier ne fait rien perdre.

## Limites connues

- Images et PDF scannés : lisibles, mais leur contenu n'est pas cherchable (pas d'OCR) ; on les retrouve par leur titre.
- Renommer un **dossier** de cours ou de sous-module lui fait perdre son ordre manuel (ses chapitres gardent tout).
- Sur un dossier OneDrive ou réseau, les changements peuvent être détectés avec retard ; relancer l'app force une
  synchronisation complète.
- L'installeur n'est pas signé : avertissement SmartScreen au premier lancement (voir *Installer*).

Historique des versions : [CHANGELOG.md](CHANGELOG.md).

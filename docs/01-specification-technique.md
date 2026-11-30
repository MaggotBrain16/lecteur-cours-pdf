# Révisions — Spécification technique (étape 1)

> Statut : **brouillon à valider**. Aucune ligne de code n'est écrite avant validation des étapes 1 à 3.

## 1. Vue d'ensemble

Principe directeur : **Rust fait le travail disque, React fait tout le reste.**

```
┌──────────────────────────── Fenêtre Tauri (WebView2) ─────────────────────────────┐
│ React + TS                                                                        │
│  features/library   features/reader   features/search   features/importer        │
│  features/settings  features/sync (scan → réconciliation → indexation)           │
│        │                    │                    │                               │
│        ▼                    ▼                    ▼                               │
│  db/ (repositories SQL) ─► @tauri-apps/plugin-sql ─► SQLite (+ FTS5)              │
│  pdf.js (rendu + extraction texte, dans des Web Workers)                          │
│  plugin-fs : readFile (lire un PDF) + watch (surveiller le dossier racine)        │
│  plugin-dialog : choisir le dossier racine / les PDF à importer                   │
└──────────────┬────────────────────────────────────────────────────────────────────┘
               │ invoke() — 3 commandes
┌──────────────▼───────────── Back Rust (src-tauri) ────────────────────────────────┐
│ scan_root   : parcourt 2 niveaux, calcule les empreintes (BLAKE3), émet la progression │
│ import_pdfs : copie des PDF dans <racine>/<cours>/<sous-module> sans jamais écraser   │
│ allow_root  : autorise le dossier racine dans le scope de plugin-fs                │
│ migrations SQL (déclarées dans plugin-sql)                                         │
└───────────────────────────────────────────────────────────────────────────────────┘
```

Pourquoi ce découpage :
- `tauri-plugin-sql` expose la base **au front**. Faire aussi écrire Rust dans la même base créerait deux
  propriétaires des données. Donc Rust reste **sans état** : il renvoie des faits sur le disque, le front décide
  quoi en faire en base. Les fonctions Rust sont pures → faciles à tester unitairement.
- L'extraction de texte est imposée via pdf.js, donc côté front de toute façon.

## 2. Architecture du code

**Monolithe modulaire découpé par fonctionnalité** (« feature folders »), pas de couches génériques
(pas de Redux, pas de clean-architecture à 5 niveaux) : une app locale mono-utilisateur, ~6 écrans.
Chaque fonctionnalité regroupe ses composants, ses hooks et son CSS ; l'accès aux données passe par un
seul dossier `db/` pour que le SQL ne soit pas éparpillé.

```
src/
  app/           App.tsx, routes, thème, layout (barre latérale + fil d'Ariane)
  features/
    library/     accueil (cartes), écran cours, arbre latéral, glisser-déposer d'ordre
    reader/      lecteur pdf.js, barre d'outils, raccourcis
    search/      palette Ctrl+K
    importer/    zone de dépôt + formulaire cours/sous-module
    settings/    réglages
    sync/        surveillance → scan → réconciliation → file d'indexation
  db/            connexion, requêtes par table (cours, chapitres, progression…)
  shared/        composants communs (Badge, ProgressBar…), lib pure (tri, noms)
src-tauri/src/
  lib.rs         enregistrement des plugins, commandes, migrations
  scan.rs        parcours + empreintes (+ tests)
  import.rs      copie sans écrasement (+ tests)
```

## 3. Librairies

| Besoin | Choix | Justification |
|---|---|---|
| Rendu PDF, zoom, recherche Ctrl+F | `pdfjs-dist` **avec son `PDFViewer`** (`pdfjs-dist/web/pdf_viewer.mjs`) | Fournit déjà défilement, rendu paresseux des pages visibles, couche texte, `PDFFindController` (surlignage). On n'écrit que la barre d'outils. |
| Base locale + recherche | `@tauri-apps/plugin-sql` (SQLite) + FTS5 | Imposé. FTS5 : index inversé, `snippet()` pour l'extrait, `remove_diacritics` pour chercher « cle » → « clé ». |
| Fichiers | `@tauri-apps/plugin-fs` (`readFile`, `watch`) | Imposé. `watch` avec anti-rebond intégré (`delayMs`). |
| Dialogues | `@tauri-apps/plugin-dialog` | Imposé. |
| Navigation | `react-router` (HashRouter) | Fil d'Ariane dérivé de l'URL, retour arrière, lien direct « chapitre X page N » depuis la recherche. Hash : pas de souci de rechargement dans la WebView. |
| Réordonner | `@dnd-kit/core` + `@dnd-kit/sortable` | Le glisser-déposer HTML5 natif n'est **pas utilisable au clavier** ; dnd-kit a un capteur clavier et des annonces lecteur d'écran → exigence d'accessibilité. |
| Empreinte | `blake3` (Rust) | 3 à 5× plus rapide que SHA-256 sur 500 PDF, API d'une ligne. Pas besoin d'un hash cryptographique « normé ». |
| Style | **CSS Modules + variables CSS** | Natif dans Vite (zéro dépendance). Les thèmes clair/sombre = un jeu de variables sous `[data-theme]` ; `prefers-color-scheme` pour « système ». Tailwind ajouterait une chaîne de build et rendrait le JSX moins lisible pour un junior. |
| Tests | Vitest (front, fonctions pures) ; `cargo test` + `tempfile` (Rust) | Imposé. |

Volontairement **non retenus** : gestionnaire d'état global (Redux/Zustand) → un contexte React `LibraryContext`
rechargé après chaque synchro suffit ; librairie de palette (`cmdk`) → `<dialog>` natif + listbox ARIA ;
kit UI → composants maison, peu nombreux.

## 4. Commandes Tauri

```rust
// Fichier connu en base, pour éviter de re-hasher ce qui n'a pas bougé.
struct FichierConnu { chemin_relatif: String, taille: u64, mtime: i64, empreinte: String }

// Résultat du scan : un PDF trouvé.
struct FichierScanne {
    chemin_relatif: String,      // "SQL/Module 03 - DDL/Les index.pdf"
    cours: Option<String>,       // None → PDF à la racine
    sous_module: Option<String>, // None → PDF directement dans le cours
    titre: String,               // "Les index" (ou "TP / exo" au niveau 3+)
    taille: u64, mtime: i64, empreinte: String,
}

#[tauri::command] async fn scan_root(app, racine: String, connus: Vec<FichierConnu>)
    -> Result<ScanResultat { fichiers: Vec<FichierScanne>, erreurs: Vec<String> }, String>;
#[tauri::command] async fn import_pdfs(racine: String, cours: String, sous_module: String, sources: Vec<String>)
    -> Result<Vec<String /* chemins relatifs créés */>, String>;
#[tauri::command] fn allow_root(app, racine: String) -> Result<(), String>;
```

- `scan_root` émet `scan://progression { fait, total }` pendant le hachage.
- Un fichier illisible (verrouillé, en cours de copie) va dans `erreurs` et sera repris au prochain événement :
  **jamais de panique**, jamais d'arrêt du scan.

## 5. Stratégie de scan

1. `std::fs::read_dir` sur 2 niveaux (pas besoin de `walkdir`). Extension `.pdf` insensible à la casse.
   Fichiers cachés / temporaires (`~$…`, `.…`) ignorés.
2. Classement :
   - `racine/x.pdf` → cours **« Non classé »**, sous-module **« Non classé »** ;
   - `racine/Cours/x.pdf` → sous-module **« Non classé »** du cours ;
   - `racine/Cours/Module/x.pdf` → cas normal ;
   - niveau 3 et plus (`Cours/Module/TP/exo.pdf`) → **rattaché au sous-module de niveau 2**, titre affiché
     « TP / exo » pour garder la trace du sous-dossier (parcours récursif sous le sous-module uniquement).
   Les « Non classé » sont signalés par un bandeau sur l'accueil et une icône dans l'arbre.
3. Empreinte : si `(chemin, taille, mtime)` est identique à un `FichierConnu`, on réutilise son empreinte ;
   sinon BLAKE3 du contenu en flux (tampon 64 Ko). Premier lancement sur 500 PDF : quelques secondes, avec barre.

## 6. Réconciliation (front, fonction pure testée)

Entrée : chapitres en base + fichiers scannés. Pour chaque fichier scanné :
1. **même chemin** en base → mise à jour (si l'empreinte a changé = PDF remplacé par une nouvelle version,
   on reporte progression/favori sur la nouvelle empreinte) ;
2. sinon **même empreinte** qu'un chapitre dont le chemin a disparu → **renommé/déplacé** : on met à jour
   chemin, sous-module, titre ; l'`id` et l'`ordre` sont conservés ;
3. sinon → nouveau chapitre.

Les chapitres en base non retrouvés sont supprimés. Progression et favoris sont **indexés par empreinte**,
pas par id : ils survivent à une suppression suivie d'un ré-ajout. Cours et sous-modules sont identifiés par
leur nom de dossier ; les dossiers vides de PDF disparaissent.
Le tout s'exécute en une seule requête groupée par table pour rester rapide.

`ponytail:` un dossier de cours/sous-module renommé perd son ordre manuel (les chapitres gardent tout).
Amélioration possible : rapprocher les dossiers par l'ensemble des empreintes qu'ils contiennent.

## 7. Surveillance

- Au démarrage : `allow_root` → scan complet (rattrape ce qui a changé app fermée) → réconciliation → indexation.
- Ensuite : `watch(racine, cb, { recursive: true, delayMs: 800 })`. **Quel que soit l'événement**
  (création, renommage, suppression), on relance la même synchro : le scan incrémental est assez rapide grâce
  au cache d'empreintes, et un seul chemin de code = moins de bugs que traiter chaque type d'événement.
- Si un événement arrive pendant une synchro, on en relance **une seule** à la fin (coalescence).
- Si le dossier racine disparaît : écran « Dossier introuvable » avec bouton « Choisir un autre dossier ».
  La base n'est pas vidée.

## 8. Indexation plein texte

- File d'attente des chapitres dont l'empreinte n'a pas encore de texte en FTS (deux copies identiques
  = indexées une seule fois).
- Pour chacun : `readFile` → pdf.js (Web Worker, n'impacte pas l'interface) → `getTextContent()` page par
  page → **une seule requête `INSERT` multi-lignes par PDF** (plugin-sql répartit les requêtes sur un pool de
  connexions, donc pas de `BEGIN/COMMIT` fiable entre deux appels ; une requête unique est atomique et rapide).
- Un PDF à la fois, petite pause entre deux PDF : l'interface reste fluide. Barre de progression discrète
  dans l'en-tête (« Indexation 132 / 517 »).
- PDF sans texte (scanné) : marqué indexé avec 0 page de texte. L'OCR est hors v1.
- « Ré-indexer » (réglages) vide la table FTS et relance la file.

## 9. Lecteur

- `PDFViewer` de pdf.js : défilement continu, rendu des seules pages visibles.
- Zoom : boutons +/−, « largeur de page » (`currentScaleValue = 'page-width'`), Ctrl + molette intercepté.
- Numéro de page / aller à la page : champ numérique lié à `currentPageNumber`.
- Ctrl+F : barre de recherche maison qui pilote `PDFFindController` (surlignage, suivant/précédent).
- Dernière page : écoutée via l'événement `pagechanging`, enregistrée avec un anti-rebond de 1 s.
  Ouverture depuis la recherche : `#/chapitre/:id?page=N&q=terme` → saute à la page et surligne.
- Boutons lu / à revoir / favori ; précédent / suivant = frères dans l'ordre du sous-module.

## 10. Ordre et noms affichés (fonction pure testée)

- `^\s*(?:module\s*)?(\d+)\s*[-–._)]?\s*(.+)$` (insensible à la casse) → numéro + libellé.
- Tri : `ordre` manuel en base s'il existe, sinon numéro, sinon alphabétique (`localeCompare` avec
  `{ numeric: true, sensitivity: 'base' }` → « é » = « e », « 2 » < « 10 »).
- Glisser-déposer : réécrit `ordre` pour tous les frères concernés. Rien n'est renommé sur le disque.

## 11. Recherche (Ctrl+K)

- Titres : `LIKE` sur cours / sous-modules / chapitres (≈ 500 lignes : instantané, pas besoin de FTS).
- Texte : `texte_page MATCH ?` + `snippet()` + `bm25()` pour le classement, jointure vers chapitre → chemin
  complet. La saisie utilisateur est échappée (mise entre guillemets, `*` en suffixe pour la recherche « en
  cours de frappe ») pour ne jamais casser la syntaxe FTS5.
- Filtre « dans le cours… » : simple `WHERE cours.id = ?`.
- Clavier : ↑/↓, Entrée, Échap ; rôle ARIA `combobox` + `listbox`.

## 12. Sécurité et intégrité

- **Aucune écriture sur un PDF existant** : plugin-fs n'a que les permissions `read` + `watch` ; la seule
  écriture disque est `import_pdfs` en Rust, avec `OpenOptions::create_new` (échec si le fichier existe).
- Capabilities Tauri minimales ; CSP stricte (pas de ressource distante) → 100 % hors ligne.
- Base SQLite en mode WAL dans le dossier de données de l'app (`%APPDATA%`), pas dans le dossier des cours.

## 13. Interface transverse

- Thème : paramètre `theme` = `clair | sombre | systeme` → `data-theme` sur `<html>` + écoute de
  `matchMedia('(prefers-color-scheme: dark)')`.
- Responsive : grille CSS ; sous 900 px la barre latérale devient un tiroir (bouton ☰, Échap pour fermer).
- Accessibilité : arbre de navigation en « boutons dépliables + liens » (`aria-expanded`, parcours à Tab — plus simple et aussi accessible qu'un `role="tree"` piloté aux flèches), `:focus-visible` marqué, cibles ≥ 32 px,
  contrastes AA dans les deux thèmes, annonces `aria-live` pour la progression d'indexation.

## 14. Tests prévus

- **Rust** : classement des 3 niveaux, PDF racine/cours → « Non classé », non-PDF ignorés, `.PDF` majuscule,
  réutilisation du cache d'empreinte, fichier illisible → erreur sans panique, import sans écrasement.
- **Vitest** : analyse des noms numérotés + tri, réconciliation (renommage, déplacement, suppression,
  remplacement de contenu, doublons), calcul des pourcentages, échappement de la requête FTS.

## 15. Décisions validées

| Sujet | Décision |
|---|---|
| PDF au niveau 3+ | Rattaché au sous-module de niveau 2, titre « sous-dossier / fichier » |
| Noms numérotés | Préfixe entièrement masqué (« Module 03 - DDL… » → « DDL… ») ; le numéro sert au tri |
| Même PDF à deux endroits | Affiché aux deux endroits, progression/favori partagés (clé = empreinte), indexé une fois |
| Conflit de nom à l'import | Copie renommée « Nom (2).pdf » ; import sauté si le contenu est identique à l'existant |
| Direction visuelle (étape 3) | « Surligneurs pastel » : fond papier `#F7F8FB`, encre `#1B2A4A` ; rose `#FFB8D0` = fait (lu, progression) ; orange pastel `#FFC4A3` = à revoir ; jaune `#FBE38E` **uniquement** pour les mots trouvés ; sombre = ardoise `#12182A` |
| Typographie | Bricolage Grotesque (titres) + Atkinson Hyperlegible (texte), **embarquées** via `@fontsource/*` (hors ligne, pas de Google Fonts) |
| Couleur par cours | Attribuée automatiquement dans une palette de 6 pastels, modifiable dans Réglages → colonne `cours.couleur` |
| Miniatures | Page 1 rendue par pdf.js pendant l'indexation, enregistrée en WebP dans `%APPDATA%/…/miniatures/<empreinte>.webp` (rien en base, rien dans le dossier des cours) |
| Animation « Lu » | Balayage de surligneur de 0,45 s sur le statut ; désactivée si `prefers-reduced-motion` |
| Accueil | « Reprendre la lecture » en tête (grande carte), message d'accueil avec le nombre de chapitres « À revoir » |

## 16. Risques à lever en premier (spike de 30 min au début du dev)

1. FTS5 bien compilé dans le SQLite embarqué par plugin-sql (`libsqlite3-sys` bundled l'active normalement).
2. `readFile` de gros PDF (50 Mo+) via IPC : si lent, bascule sur le protocole `asset://` (lecture en flux).
3. `watch` récursif fiable sur un dossier OneDrive/réseau → sinon, bouton « Rafraîchir » de secours.

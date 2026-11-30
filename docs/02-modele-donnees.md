# Révisions — Modèle de données et diagrammes (étape 2)

> Statut : **brouillon à valider**. Suite de `01-specification-technique.md`.

## 1. Schéma de la base (Mermaid ER)

```mermaid
erDiagram
    COURS ||--|{ SOUS_MODULE : "contient 1..n"
    SOUS_MODULE ||--|{ CHAPITRE : "contient 1..n"
    CHAPITRE }o--o| PROGRESSION : "partage via empreinte"
    CHAPITRE }o--o| FAVORI : "partage via empreinte"
    CHAPITRE }o--o{ TEXTE_PAGE : "texte via empreinte (1 ligne / page)"

    COURS {
        int id PK
        text nom_dossier UK "'' = PDF posés à la racine (Non classé)"
        int ordre "NULL = ordre automatique"
        text couleur "pastel choisi, ex. #B5D4FF"
    }
    SOUS_MODULE {
        int id PK
        int cours_id FK "ON DELETE CASCADE"
        text nom_dossier "'' = PDF posés dans le cours (Non classé)"
        int ordre "NULL = ordre automatique"
    }
    CHAPITRE {
        int id PK
        int sous_module_id FK "ON DELETE CASCADE"
        text chemin_relatif UK "SQL/Module 03 - DDL/Les index.pdf"
        text titre "nom sans .pdf, ou 'TP / exo' si niveau 3+"
        text empreinte "BLAKE3 hex, indexé"
        int taille "octets"
        int mtime "ms epoch, pour le cache d'empreinte"
        int nb_pages "NULL tant que non indexé"
        int ordre "NULL = ordre automatique"
        int indexe_le "NULL = texte pas encore extrait"
    }
    PROGRESSION {
        text empreinte PK
        text statut "non_lu | lu | a_revoir"
        int derniere_page
        int ouvert_le "pour Reprendre la lecture"
    }
    FAVORI {
        text empreinte PK
        int ajoute_le
    }
    PARAMETRE {
        text cle PK "racine, theme"
        text valeur
    }
    TEXTE_PAGE {
        text contenu "colonne indexée FTS5"
        text empreinte "UNINDEXED"
        int page "UNINDEXED, base 1"
    }
```

**Pourquoi `PROGRESSION`, `FAVORI` et `TEXTE_PAGE` sont liés par `empreinte` et pas par `chapitre.id`** :
l'empreinte identifie le *contenu*. Un renommage, un déplacement, une suppression puis un ré-ajout, ou une copie
identique à un autre endroit retombent sur la même empreinte → la progression et le texte indexé suivent.
Conséquence assumée : pas de clé étrangère SQL sur ces liens (une progression peut survivre à son chapitre).

### DDL de la migration initiale

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE cours (
  id          INTEGER PRIMARY KEY,
  nom_dossier TEXT NOT NULL UNIQUE,
  ordre       INTEGER,
  couleur     TEXT NOT NULL            -- attribuée à la création, modifiable dans Réglages
);

CREATE TABLE sous_module (
  id          INTEGER PRIMARY KEY,
  cours_id    INTEGER NOT NULL REFERENCES cours(id) ON DELETE CASCADE,
  nom_dossier TEXT NOT NULL,
  ordre       INTEGER,
  UNIQUE (cours_id, nom_dossier)
);

CREATE TABLE chapitre (
  id             INTEGER PRIMARY KEY,
  sous_module_id INTEGER NOT NULL REFERENCES sous_module(id) ON DELETE CASCADE,
  chemin_relatif TEXT NOT NULL UNIQUE,
  titre          TEXT NOT NULL,
  empreinte      TEXT NOT NULL,
  taille         INTEGER NOT NULL,
  mtime          INTEGER NOT NULL,
  nb_pages       INTEGER,
  ordre          INTEGER,
  indexe_le      INTEGER
);
CREATE INDEX idx_chapitre_empreinte ON chapitre(empreinte);
CREATE INDEX idx_chapitre_sous_module ON chapitre(sous_module_id);

CREATE TABLE progression (
  empreinte     TEXT PRIMARY KEY,
  statut        TEXT NOT NULL DEFAULT 'non_lu' CHECK (statut IN ('non_lu', 'lu', 'a_revoir')),
  derniere_page INTEGER NOT NULL DEFAULT 1,
  ouvert_le     INTEGER
);

CREATE TABLE favori (
  empreinte TEXT PRIMARY KEY,
  ajoute_le INTEGER NOT NULL
);

CREATE TABLE parametre (
  cle    TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);

-- remove_diacritics 2 : « cle » trouve « clé » ; empreinte/page ne sont pas indexées, seulement stockées.
CREATE VIRTUAL TABLE texte_page USING fts5(
  contenu,
  empreinte UNINDEXED,
  page UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

### Requêtes clés (pour vérifier que le schéma suffit)

| Besoin | Requête (résumé) |
|---|---|
| Progression d'un sous-module | `COUNT(*)` chapitres vs `COUNT(*) WHERE p.statut = 'lu'` via `LEFT JOIN progression p USING (empreinte)` |
| Progression d'un cours | même chose avec `JOIN sous_module` et `GROUP BY cours_id` |
| Reprendre la lecture | `chapitre JOIN progression … ORDER BY ouvert_le DESC LIMIT 5` |
| Favoris | `chapitre JOIN favori USING (empreinte)` |
| Recherche texte | `SELECT empreinte, page, snippet(texte_page, 0, '<mark>', '</mark>', '…', 12) FROM texte_page WHERE texte_page MATCH ? ORDER BY bm25(texte_page)` puis jointure `chapitre` → sous-module → cours |
| File d'indexation | chapitres dont **aucun** chapitre de même empreinte n'a `indexe_le` renseigné |

Un « Non classé » est simplement un `nom_dossier = ''` : aucune table ni colonne en plus ; l'affichage traduit
`''` en « Non classé » et ajoute l'icône d'avertissement.

## 2. Diagramme de classes UML (types et modules du code)

```mermaid
classDiagram
    direction LR

    class Statut {
        <<enumeration>>
        non_lu
        lu
        a_revoir
    }
    class Cours {
        +id: number
        +nomDossier: string
        +ordre: number | null
        +sousModules: SousModule[]
        +progression() Pourcentage
    }
    class SousModule {
        +id: number
        +coursId: number
        +nomDossier: string
        +ordre: number | null
        +chapitres: Chapitre[]
        +estNonClasse() bool
        +progression() Pourcentage
    }
    class Chapitre {
        +id: number
        +sousModuleId: number
        +cheminRelatif: string
        +titre: string
        +empreinte: string
        +statut: Statut
        +favori: bool
        +dernierePage: number
    }
    Cours "1" *-- "1..n" SousModule
    SousModule "1" *-- "1..n" Chapitre
    Chapitre --> Statut

    class nommage {
        <<module pur>>
        +analyserNom(nom) NumeroLibelle
        +trier(elements) elements
    }
    class reconciliation {
        <<module pur>>
        +reconcilier(enBase, scannes) Changements
    }
    class Changements {
        +aCreer: FichierScanne[]
        +aMettreAJour: ChapitreMaj[]
        +aSupprimer: number[]
        +empreintesRemplacees: Map
    }
    reconciliation ..> Changements

    class Synchroniseur {
        -enCours: bool
        -relanceDemandee: bool
        +demarrer(racine)
        +synchroniser()
    }
    class IndexeurTexte {
        +progression: fait / total
        +lancerFile()
        +reindexerTout()
    }
    class db {
        <<module>>
        cours / sousModules / chapitres
        progression / favoris / parametres
        recherche
    }
    class commandesRust {
        <<Tauri>>
        +scan_root(racine, connus) ScanResultat
        +import_pdfs(racine, cours, sousModule, sources) string[]
        +allow_root(racine)
    }

    Synchroniseur ..> commandesRust : scan_root
    Synchroniseur ..> reconciliation
    Synchroniseur ..> db
    Synchroniseur ..> IndexeurTexte : après chaque synchro
    IndexeurTexte ..> db
    db ..> Cours : construit l'arbre
    Cours ..> nommage : tri + libellé
```

Les classes métier (`Cours`, `SousModule`, `Chapitre`) seront de simples **types TypeScript** + fonctions ;
les méthodes affichées ici (`progression()`, `estNonClasse()`) seront des fonctions pures du module
correspondant. Seuls `Synchroniseur` et `IndexeurTexte` ont un état (verrou, file d'attente).

## 3. Diagramme d'activité — « Ouvrir un chapitre »

```mermaid
flowchart TD
    A([Clic sur un chapitre<br/>carte, arbre, recherche, Reprendre, précédent/suivant]) --> B["Navigation #/chapitre/:id?page=N&q=terme"]
    B --> C[(Lire le chapitre + sa progression en base)]
    C --> D{Chapitre trouvé ?}
    D -- non --> D1[Message « Chapitre introuvable »<br/>+ lien vers l'accueil] --> Z([Fin])
    D -- oui --> E["readFile(racine + chemin_relatif)"]
    E --> F{Lecture OK ?}
    F -- non --> F1[Message « Fichier déplacé ou supprimé »<br/>+ lancer une synchro] --> Z
    F -- oui --> G[pdf.js charge le document<br/>dans PDFViewer]
    G --> H{Page demandée ?}
    H -- "?page=N" --> I[Aller à la page N]
    H -- non --> J[Aller à progression.derniere_page<br/>sinon page 1]
    I --> K{"Terme ?q ?"}
    J --> K
    K -- oui --> L[PDFFindController surligne le terme]
    K -- non --> M
    L --> M[(UPSERT progression :<br/>ouvert_le = maintenant,<br/>statut non_lu si nouveau)]
    M --> N[Lecture : défilement, zoom, Ctrl+F]
    N --> O{Événement}
    O -- "changement de page" --> P[(Enregistrer derniere_page<br/>anti-rebond 1 s)] --> N
    O -- "Lu / À revoir / Favori" --> Q[(Mettre à jour progression / favori)] --> R[Rafraîchir badges et pourcentages] --> N
    O -- "Précédent / Suivant" --> A
    O -- "Quitter" --> S[(Enregistrer la page courante)] --> Z
```

## 4. Diagramme d'activité — « Import / scan »

```mermaid
flowchart TD
    subgraph Declencheurs[Déclencheurs]
        T1([Démarrage de l'app])
        T2([Événement de surveillance<br/>ajout / renommage / suppression])
        T3([Import : glisser-déposer<br/>ou bouton Importer])
        T4([Réglages : changer de dossier])
    end

    T3 --> I1[Choisir le cours puis le sous-module<br/>existants ou nouveaux]
    I1 --> I2[["import_pdfs (Rust)"]]
    I2 --> I3[Créer les dossiers si besoin]
    I3 --> I4{Pour chaque PDF :<br/>nom déjà pris ?}
    I4 -- non --> I6[Copier avec create_new]
    I4 -- oui --> I5{Même empreinte ?}
    I5 -- oui --> I7[Sauter : déjà présent]
    I5 -- non --> I8["Copier en « Nom (2).pdf »"]
    I6 --> I9[Résumé : copiés / sautés / erreurs]
    I7 --> I9
    I8 --> I9
    I9 --> S0

    T4 --> R1[(Enregistrer parametre racine)] --> R2[["allow_root (Rust)"]] --> R3[Relancer la surveillance] --> S0
    T1 --> R0{Racine connue ?}
    R0 -- non --> R4[Écran d'accueil :<br/>choisir le dossier] --> T4
    R0 -- oui --> R5{Dossier existe ?}
    R5 -- non --> R6[Écran « Dossier introuvable »] --> Fin
    R5 -- oui --> R2
    T2 --> S0

    S0{Synchro déjà en cours ?}
    S0 -- oui --> S1[relanceDemandee = vrai] --> Fin([Fin])
    S0 -- non --> S2[(Lire les fichiers connus :<br/>chemin, taille, mtime, empreinte)]
    S2 --> S3[["scan_root (Rust)<br/>2 niveaux, niveau 3+ → sous-module"]]
    S3 --> S4{Fichier inchangé ?<br/>taille + mtime}
    S4 -- oui --> S5[Réutiliser l'empreinte]
    S4 -- non --> S6[Calculer BLAKE3<br/>émettre scan://progression]
    S5 --> S7
    S6 --> S7[Fichiers scannés + erreurs]
    S7 --> S8[reconcilier : même chemin → MAJ,<br/>même empreinte → déplacé,<br/>sinon → nouveau, restants → supprimés]
    S8 --> S9[(Appliquer en base :<br/>cours / sous-modules / chapitres,<br/>reporter les empreintes remplacées)]
    S9 --> S10[Rafraîchir l'interface<br/>+ bandeau « Non classé » si besoin]
    S10 --> S11[Indexation en tâche de fond]
    S11 --> S12{Empreinte à indexer ?}
    S12 -- oui --> S13[pdf.js : texte page par page<br/>→ 1 INSERT multi-lignes<br/>→ indexe_le, nb_pages] --> S12
    S12 -- non --> S14{relanceDemandee ?}
    S14 -- oui --> S15[relanceDemandee = faux] --> S2
    S14 -- non --> Fin
```

`ponytail:` l'indexation est représentée à la suite de la synchro pour la lisibilité ; dans le code, elle tourne
dans sa propre file et une nouvelle synchro ne l'interrompt pas (elle y ajoute seulement des empreintes).

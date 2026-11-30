-- Migration 1 : schéma initial (voir docs/02-modele-donnees.md).
-- Le mode WAL et les clés étrangères sont activés par sqlx à chaque connexion.

-- Un dossier de 1er niveau. nom_dossier = '' : PDF posés directement à la racine (« Non classé »).
CREATE TABLE cours (
  id          INTEGER PRIMARY KEY,
  nom_dossier TEXT NOT NULL UNIQUE,
  ordre       INTEGER,                 -- NULL = ordre automatique (numéro puis alphabétique)
  couleur     TEXT NOT NULL            -- pastel attribué à la création, modifiable dans Réglages
);

-- Un dossier de 2e niveau. nom_dossier = '' : PDF posés directement dans le cours (« Non classé »).
CREATE TABLE sous_module (
  id          INTEGER PRIMARY KEY,
  cours_id    INTEGER NOT NULL REFERENCES cours(id) ON DELETE CASCADE,
  nom_dossier TEXT NOT NULL,
  ordre       INTEGER,
  UNIQUE (cours_id, nom_dossier)
);

-- Un PDF. L'empreinte (hash du contenu) relie le chapitre à sa progression, son favori et son texte.
CREATE TABLE chapitre (
  id             INTEGER PRIMARY KEY,
  sous_module_id INTEGER NOT NULL REFERENCES sous_module(id) ON DELETE CASCADE,
  chemin_relatif TEXT NOT NULL UNIQUE,
  titre          TEXT NOT NULL,
  empreinte      TEXT NOT NULL,
  taille         INTEGER NOT NULL,
  mtime          INTEGER NOT NULL,
  nb_pages       INTEGER,              -- NULL tant que le PDF n'a pas été indexé
  ordre          INTEGER,
  indexe_le      INTEGER               -- NULL = texte pas encore extrait
);
CREATE INDEX idx_chapitre_empreinte ON chapitre(empreinte);
CREATE INDEX idx_chapitre_sous_module ON chapitre(sous_module_id);

-- Clé = empreinte : la progression survit aux renommages, déplacements et ré-imports.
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

-- Réglages clé / valeur : 'racine', 'theme'.
CREATE TABLE parametre (
  cle    TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);

-- Texte des PDF, une ligne par page. remove_diacritics 2 : « cle » trouve « clé ».
CREATE VIRTUAL TABLE texte_page USING fts5(
  contenu,
  empreinte UNINDEXED,
  page UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);

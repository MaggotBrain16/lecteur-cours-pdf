-- Notes attachées aux fiches (une fiche peut en avoir plusieurs).
-- Synchronisées avec le téléphone : identifiant unique créé par l'appareil qui écrit la note, date de dernière
-- modification pour départager deux versions, et suppression « douce » (la suppression doit aussi voyager).
CREATE TABLE note (
  id         TEXT PRIMARY KEY,
  empreinte  TEXT NOT NULL,
  texte      TEXT NOT NULL,
  cree_le    INTEGER NOT NULL,
  modifie_le INTEGER NOT NULL,
  supprime   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_note_empreinte ON note(empreinte);

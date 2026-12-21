-- Place de la fiche dans son module, lue dans le bandeau de la page 1 (voir src/features/library/position.ts).
-- NULL = pas encore cherchée, 0 = la fiche n'en a pas.
ALTER TABLE chapitre ADD COLUMN position INTEGER;

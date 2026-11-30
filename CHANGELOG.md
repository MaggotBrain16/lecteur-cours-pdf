# Historique des versions

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; versions selon
[SemVer](https://semver.org/lang/fr/).

## [1.0.0] — 2026-11-30

Première version.

### Ajouté
- Bibliothèque en trois niveaux (cours › sous-modules › chapitres) lue depuis un dossier, avec tri par préfixe
  numéroté, « Non classé » signalé, couleur par cours et ordre manuel par glisser-déposer (souris et clavier).
- Synchronisation automatique du dossier (ajout, renommage, déplacement, suppression) ; progression, statut et
  favoris liés à l'empreinte du contenu, donc conservés après un renommage.
- Lecteur PDF : rendu net, zoom (100 % par défaut), deux pages côte à côte, aller à une page, recherche Ctrl+F,
  dernière page mémorisée, statut Non lu / Lu / À revoir, favori, chapitre précédent / suivant.
- Lecture des images PNG, JPEG, WebP, GIF et BMP.
- Recherche Ctrl+K dans les titres et le texte des PDF (FTS5), extrait surligné, ouverture à la bonne page,
  filtre par cours.
- Import par bouton ou glisser-déposer, sans jamais écraser un fichier.
- Accueil : reprendre la lecture, progression par cours, favoris, « À revoir ».
- Thème clair / sombre / Windows, animations sobres (désactivées si Windows demande moins d'animations),
  interface utilisable au clavier et en petite fenêtre.
- Installeur Windows (NSIS, en français, sans droits administrateur).

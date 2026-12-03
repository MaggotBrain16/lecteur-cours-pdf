# Historique des versions

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; versions selon
[SemVer](https://semver.org/lang/fr/).

## [1.1.0] — 2026-12-03

### Ajouté
- Partage Wi-Fi avec l'app mobile Révisions (Réglages › Téléphone) : QR code de connexion, code d'accès
  aléatoire (modifiable), lecture seule ; les fichiers sont servis par empreinte, jamais par chemin. Le partage
  redémarre tout seul au lancement s'il était actif.
- Construction de l'installeur Windows par GitHub Actions à chaque tag `v*`.

### Corrigé
- Base existante qui ne s'ouvrait plus (« Chargement de ta bibliothèque… » sans fin) quand l'app était compilée
  avec d'autres fins de ligne que la v1.0.0 : la migration SQL garde désormais toujours la même empreinte.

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

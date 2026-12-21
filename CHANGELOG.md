# Historique des versions

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; versions selon
[SemVer](https://semver.org/lang/fr/).

## [1.4.0] — 2026-12-21

### Ajouté
- Ordre du cours automatique : le numéro écrit dans le bandeau de chaque fiche (« fiche 8 sur 11 ») sert à la ranger
  dans son module, sur le PC et sur le téléphone. Les fiches sans numéro (récaps, synthèses) passent à la fin.
- Bouton « Remettre dans l’ordre du cours » sur la page d’un cours, quand des fiches ont été déplacées à la main
  (l’ordre manuel reste prioritaire tant qu’on ne l’utilise pas).

## [1.3.0] — 2026-12-09

### Ajouté
- Fiches mobiles : les fiches du dossier « mobile » (même organisation que le reste) sont rattachées à leur fiche PC
  (cours « … mobile », module par numéro, fiche par nom). Une seule ligne, deux versions : statut et favori partagés,
  bascule PC / Mobile dans le lecteur. Une fiche mobile sans équivalent s’affiche comme fiche « mobile seulement ».
- Réglages › Fiches affichées : les deux, fiches PC ou fiches mobiles.
- Notes sur les fiches : bouton « Notes » du lecteur (plusieurs notes par fiche, modifiables), retrouvées par la
  recherche et synchronisées avec le téléphone.
- Ranger une fiche dans un autre cours ou module (bouton dossier sur la page d'un cours), y compris dans un nouveau
  dossier : le fichier est déplacé sur le disque avec sa version mobile ; statut, favori et notes le suivent.
- Téléphone → PC : l'ordre choisi, les notes et les rangements faits sur le téléphone arrivent sur le PC.

### Modifié
- Recherche plus précise : les mots cherchés doivent commencer un mot (« vue » ne trouve plus « revue »),
  "expression exacte" entre guillemets, -mot pour exclure ; les titres qui commencent par la recherche d'abord.

### Sécurité
- serde_json 1.0.157 : corrige RUSTSEC-2026-0649, RUSTSEC-2026-0650 et RUSTSEC-2026-0659.

## [1.2.0] — 2026-12-03

### Ajouté
- Mises à jour depuis l'app (Réglages › Mises à jour) : recherche d'une nouvelle version, nouveautés, installation
  et redémarrage en un clic. Les mises à jour sont signées : l'app refuse un fichier qui ne vient pas du projet.
- Mode lecture plein écran (bouton de la barre d'outils ou F11, Échap pour sortir) : sans en-tête, barre d'outils
  effacée quand la souris ne bouge plus.

### Corrigé
- Recherche dans un chapitre : le surlignage tombe désormais exactement sur le mot trouvé.
- Le bouton retour du lecteur ramène à la page d'où le chapitre a été ouvert (« À revoir », Favoris, accueil…).

### Sécurité
- Partage Wi-Fi : code comparé en temps constant, 16 requêtes simultanées au plus.
- SQLite corrigé (RUSTSEC-2026-0459) via tauri-plugin-sql 2.7 ; dépendances à jour, audit npm et cargo
  automatique chaque semaine (voir SECURITY.md).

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

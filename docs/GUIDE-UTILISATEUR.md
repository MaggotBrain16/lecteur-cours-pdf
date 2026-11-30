# Guide d'utilisation — Révisions

## Premier lancement

1. Ouvre **Révisions** depuis le menu Démarrer.
2. Clique sur **Choisir mon dossier de cours** et sélectionne le dossier qui contient tes cours.
3. L'app analyse tes fichiers (barre « Analyse des fichiers » en haut), puis lit le texte des PDF en tâche de fond
   (« Indexation du texte »). Tu peux utiliser l'app pendant ce temps.

Ranger ses cours : un dossier par **cours**, dedans un dossier par **sous-module**, dedans les **chapitres**
(PDF ou images). Exemple : `SQL › Module 03 - DDL › Les index.pdf`.

- `Module 03 - ` ou `01. ` en début de nom fixe l'ordre, puis est masqué à l'affichage.
- Un fichier posé directement dans un cours (sans sous-module) apparaît dans **« Non classé »**, avec un
  avertissement orange : range-le dans un sous-module quand tu veux.

## L'accueil

- **Reprendre la lecture** : le dernier chapitre ouvert, à la page où tu t'es arrêté, puis les deux précédents.
- **Mes cours** : chaque cours avec sa couleur, son nombre de chapitres et ta progression (% de chapitres lus).
- **Favoris** : les chapitres marqués d'une étoile.

La barre latérale donne accès à tout : Accueil, Favoris, À revoir, chaque cours (flèche pour déplier ses
sous-modules) et Réglages. En petite fenêtre, elle se replie : bouton ▯ en haut à gauche, `Échap` pour la fermer.

## Un cours

Les sous-modules sont repliés : clique sur un titre pour le déplier. Chaque chapitre affiche sa miniature,
son nombre de pages, où tu t'es arrêté, son statut et l'étoile de favori.

**Changer l'ordre** (cours, sous-modules ou chapitres) : attrape la poignée ⠿ et fais glisser.
Au clavier : `Tab` jusqu'à ⠿, `Espace`, flèches, `Espace` pour déposer (`Échap` pour annuler).
L'ordre est enregistré dans l'app : tes fichiers ne sont pas renommés.

## Le lecteur

| Action | Comment |
|---|---|
| Changer de page | Défilement, flèches `←` `→`, ou le numéro de page en bas |
| Zoomer | Boutons `−` `+`, `Ctrl` + molette, `Ctrl` + `+` / `-` |
| Revenir à 100 % | Clic sur le pourcentage |
| Ajuster à la largeur | Bouton ↔ |
| Deux pages côte à côte | Bouton ▯▯ (PDF de plus d'une page ; ton choix est retenu) |
| Chercher dans le chapitre | `Ctrl` + `F`, `Entrée` / `Maj` + `Entrée` pour suivant / précédent |
| Chapitre précédent / suivant | Boutons aux extrémités de la barre du bas |
| Statut | **Non lu / Lu / À revoir** en haut à droite |
| Favori | Étoile en haut à droite |

La dernière page lue est retenue : le chapitre se rouvre là où tu l'as laissé.

Les **images** (PNG, JPEG, WebP, GIF, BMP) s'ouvrent dans le même lecteur, avec zoom, statut et favori.

## Rechercher (Ctrl + K)

Depuis n'importe quel écran, `Ctrl` + `K` (ou la barre « Rechercher dans mes cours ») :

- **Titres** : cours, sous-modules et chapitres ;
- **Dans le texte des PDF** : l'extrait trouvé et sa page. `Entrée` ouvre le chapitre **à cette page**,
  le mot surligné.

Les accents ne comptent pas (« cle » trouve « clé »). Le menu à droite limite la recherche à un cours.
Le contenu des images et des PDF scannés n'est pas cherchable : retrouve-les par leur titre.

## Importer des fichiers

Glisse des PDF ou des images sur la fenêtre, ou clique sur **Importer des PDF** (accueil) /
**Importer dans …** (écran d'un cours). Choisis le cours et le sous-module, existants ou nouveaux,
puis **Copier dans le dossier**.

- Les fichiers sont **copiés** : les originaux ne bougent pas.
- Un fichier identique déjà présent est ignoré ; un fichier différent portant le même nom est copié en
  « Nom (2).pdf ». Rien n'est jamais écrasé.

## Réglages

- **Dossier des cours** : en changer à tout moment. Ta progression est conservée.
- **Recherche dans le texte** : *Tout ré-indexer* si des résultats semblent manquer.
- **Apparence** : thème clair, sombre ou « Comme Windows », et couleur de chaque cours.

## Questions fréquentes

**Mes favoris ont-ils disparu si je renomme un fichier ?** Non. L'app reconnaît un fichier par son contenu :
renommé, déplacé ou réimporté, il garde sa progression, son statut et son étoile.

**« Dossier introuvable » au démarrage ?** Le dossier a été déplacé, renommé, ou est sur une clé USB débranchée.
Rebranche-la, ou choisis le nouvel emplacement : ta progression est conservée.

**L'app modifie-t-elle mes PDF ?** Jamais. Elle lit tes fichiers ; seul l'import ajoute de nouveaux fichiers.

**Où sont mes données ?** Dans `%APPDATA%\com.revisions.app\` (base) et `%LOCALAPPDATA%\com.revisions.app\`
(miniatures). Rien n'est envoyé sur Internet.

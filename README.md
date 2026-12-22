# Suivi nutrition

Appli perso (PWA pour iPhone) de suivi des calories et macros, avec stock du frigo. Aucune installation, aucun serveur : les données sont sur l'appareil (IndexedDB), s'exportent en JSON et peuvent être copiées dans un dépôt GitHub privé (Réglages > Synchronisation).

## Étapes
1. Catalogue d'aliments, journal du jour, budget, thème, export/import (fait)
2. Frigo : stock, déduction automatique, mode « + Courses » (fait)
3. Scan de code-barres + Open Food Facts (fait)
4. Suivi du poids, tour de taille, moyennes sur 7 jours, idées de repas selon le frigo (fait)
5. Motivation : messages d'encouragement, séries avec joker, 26 trophées, niveaux, objectif de poids, bilan de la semaine (fait, `js/motivation.js`)

## Développement
- `npm test` : tests de la logique, sans dépendance. GitHub Actions les lance à chaque PR.
- Pas d'étape de build : ouvrir `index.html` via un petit serveur statique (`python3 -m http.server`).
- `js/app.js` : démarrage et actions des boutons. `js/ui/` : un module par écran, plus `dom.js` (briques d'interface) et `store.js` (état partagé). `js/*.js` : logique pure et accès aux données, testés.
- Tout nouveau fichier JS doit être ajouté à `FILES` dans `sw.js` (un test le vérifie), car l'appli s'ouvre depuis le cache.
- À chaque déploiement, incrémenter `VERSION` dans `sw.js` ET `APP_VERSION` dans `js/version.js`.

Données produits : [Open Food Facts](https://world.openfoodfacts.org) (licence ODbL).

## Scan
- Lecteur : [ZXing](https://github.com/zxing-js/library) 0.21.3 (licence dans `vendor/`), car Safari iOS n'a pas `BarcodeDetector`.
- Un code déjà connu est retrouvé dans le catalogue local, sans appel réseau ; sinon requête Open Food Facts, puis fiche à vérifier avant enregistrement.

## Appli Muscu (`muscu/`)
Appli séparée (icône « Muscu ») pour le suivi des entraînements : séances types, séries, reps (ou secondes), chrono de récupération, commentaire par exercice et par séance, historique par semaine et progrès par exercice.
- Adresse : `https://saounaie.github.io/suivi-nutrition/muscu/`, à ajouter à l'écran d'accueil depuis Safari.
- Données à part : base IndexedDB `suivi-muscu`, service worker et caches `muscu-*` limités au dossier `muscu/`. L'appli nutrition n'y touche pas et inversement.
- Synchro bidirectionnelle : fichier `muscu.json` dans le même dépôt privé que `data.json`. Envoi après chaque changement ; récupération (ou fusion par id, suppressions respectées) à l’ouverture et au retour au premier plan, donc ordi et téléphone restent alignés.
- À chaque déploiement de Muscu, incrémenter `VERSION` dans `muscu/sw.js` ET `APP_VERSION` dans `muscu/js/version.js`.

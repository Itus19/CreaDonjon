# ☑ V4-245 — « Générer une carte » dans l'écran de nouvelle partie · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, on lance une partie dans un monde neuf sans quitter l'écran.

**À faire.**
- Un quatrième choix dans « Point de départ » (`app/nouvelle-partie/NouvellePartie.tsx`), « Un monde neuf », recommandé : il génère la carte d'après la graine de la partie (V4-244), puis suit le chemin d'une carte importée (âge du monde, histoire, lancement).
- L'aperçu de la carte (le dessin existant, d'après la géométrie), son résumé, et un bouton pour en tirer une autre.
- Une attente qui se voit, un échec qui propose l'import de fichier. L'import reste.
- Esquisses d'abord.

**Sous-tâches Haiku** : les libellés dans `messages/`.

**Critères d'acceptation**
- [x] De l'écran « Nouvelle partie » à la première scène, sans fichier.
- [x] Tirer une autre carte ne laisse rien en base.

**Dépend de.** V4-244.

**Ce qui a été fait** (28 décembre 2026)
- « Un monde neuf (conseillé) », en tête des mondes de départ. Le choisir tire la carte de la graine affichée ; la carte paraît juste dessous, avec son résumé et « En tirer une autre », qui change aussi la graine. L'ouverture de l'écran reste sur « Un monde vierge » : rien ne se génère sans qu'on l'ait demandé.
- L'aperçu ne montre que les terres, les eaux et les climats : villes, États et routes se découvrent en jouant (`src/core/worldgen/azgaar/apercu.ts`).
- Une graine changée à la main périme la carte : « Lancer » s'éteint jusqu'à la carte de cette graine. L'attente s'annule ; l'échec propose « Réessayer » et « Importer un fichier ».
- La carte vit dans l'onglet jusqu'au lancement (`lib/monde/useCarteNeuve.ts`) : en tirer une autre n'appelle ni l'app ni la base. Ensuite, c'est le chemin de l'import.
- Mesuré dans Chromium : 3,5 s sur ordinateur, 4,5 s en format téléphone. L'envoi d'un monde de 1 235 villes et 2 000 ans pèse 3,6 Mo.
- **Vérifié jusqu'à l'envoi du monde**, avec des réponses simulées : l'écriture en base et la première scène, communes à l'import, n'ont pas été rejouées pour ne rien créer sur la vraie base.

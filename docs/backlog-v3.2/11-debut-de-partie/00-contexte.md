# Backlog V3.2 — 11. Le début d'une partie solo

Retour de l'auteur (28 novembre) : « créer vraiment un début de partie, quand on appuie sur le jeu solo pour la première fois », avec un écran de paramétrage (contenus matures, graine du monde, import de carte), et un monde propre à chaque partie.

## Ce qui se passe aujourd'hui (vérifié dans le code le 28 novembre)

1. Accueil, « Nouveau monde », « Jouer en solo » : c'est le formulaire de création d'un monde de table (`CreateWorldForm` avec `modeInitial="solo"`), un nom et un système de règles. Rien d'autre.
2. `createWorldAction` (`app/actions.ts`) crée le monde et sa campagne unique (`createWorldWithCampaign`), puis **redirige vers l'assistant de création de personnage de l'écran MJ** (`/m/[monde]/mj/creation-personnage`). L'auteur avait raison.
3. Cet assistant crée la fiche **sans la réclamer** (`CharacterCreatorWizard`, `campaignId={null}`). Ouvrir le solo affiche alors « Aucun personnage à jouer : réclame une fiche depuis l'onglet Personnage ». Il faut un détour pour jouer.
4. Le **questionnaire de psyché à la Ultima IV n'existe pas** : V3.2-36 est écrit (`07-vie-du-monde.md`), rien n'est codé (aucune trace dans `src/`).
5. Les réglages de récit existent, mais seulement dans les réglages de la campagne, une fois la partie lancée : la personne du récit, le registre, les scènes intimes (`recit` dans `table_settings`, V3.2-5), l'affichage du DD et de l'issue (`solo_show_outcome`, V3.2-20).
6. Il n'y a pas de graine de monde : les tirages partent de `deriveSeed(0, …)` (`npcSheet.ts`, `sceneSketches.ts`, `sceneWeather.ts`) ou de la graine d'une ville. Deux parties tirent donc les mêmes gens.
7. Une carte Azgaar se lit en monde abstrait (G-7a, `src/core/worldgen/azgaar/`, fusionné). L'import en monde neuf depuis l'accueil (G-7b, PR #42) n'est pas fusionné.
8. Plusieurs parties peuvent partager un monde. Dupliquer un monde existe (`duplicateWorld`, V3-F3, ADR 0058), mais rien ne le fait à la création d'une partie.

## Ordre recommandé

V3.2-88 (réclamer la fiche : c'est le détour d'aujourd'hui, et c'est petit) et V3.2-104 (la description du personnage), puis V3.2-89 (un monde par partie, ADR), puis V3.2-90 (la graine), V3.2-91 (l'écran de nouvelle partie), V3.2-92 (la carte), puis V3.2-93 (le parcours complet et la scène d'ouverture). Le questionnaire V3.2-36 se branche dans le parcours dès qu'il existe ; il ne bloque rien.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-88](088-en-solo-le-personnage-cree-est.md) | ☑ | Sonnet | sans | En solo, le personnage créé est le personnage joué |
| [V3.2-89](089-un-monde-a-soi-pour-chaque.md) | ☑ | Opus | sans | Un monde à soi pour chaque partie solo |
| [V3.2-90](090-la-graine-du-monde.md) | ☑ | Opus | sans | La graine du monde |
| [V3.2-91](091-l-ecran-nouvelle-partie.md) | ☑ | Sonnet | sans | L'écran « Nouvelle partie » |
| [V3.2-92](092-partir-d-une-carte-importee.md) | ☑ | Opus | sans | Partir d'une carte importée |
| [V3.2-93](093-le-parcours-de-premiere-partie-et.md) | ☑ | Opus | **avec** | Le parcours de première partie et la scène d'ouverture |
| [V3.2-104](104-le-personnage-se-decrit-a-la.md) | ☑ | Sonnet | sans | Le personnage se décrit à la création, et l'IA le lit |
| [V3.2-105](105-les-reglages-de-la-partie-depuis.md) | ☑ | Sonnet | sans | Les réglages de la partie, depuis l'écran solo |
| [V3.2-106](106-la-faim-et-la-soif.md) | ☑ | Opus | sans | La faim et la soif |
| [V3.2-155](155-les-lieux-alentour-naissent-pendant.md) | ☑ | Opus | sans | Les lieux alentour naissent pendant la partie |
| [V3.2-174](174-un-ton-preregle-pour-chaque-contenu.md) | ☑ | Opus | **avec** | Un ton préréglé pour chaque contenu mature |
| [V3.2-183](183-saisir-l-age-a-la-creation.md) | ☑ | Opus | sans | Saisir l'âge à la création, et l'année de naissance suit |
| [V3.2-184](184-choisir-le-calendrier-et-l-age-du-monde.md) | ☑ | Opus | sans | Choisir le calendrier et l'âge du monde avant de jouer |
| [V3.2-202](202-choisir-son-espece-dans-un-monde-importe.md) | ☑ | Opus | sans | Choisir son espèce dans un monde importé, et des étapes cochées seulement quand elles sont faites |
| [V3.2-211](211-faire-defiler-le-questionnaire-de-psyche.md) | ☑ | Sonnet | sans | Faire défiler le questionnaire de psyché et sa synthèse |
| [V3.2-212](212-fusionner-apercu-et-synthese-du-questionnaire.md) | ☑ | Sonnet | sans | Fusionner l'aperçu et la synthèse du questionnaire de psyché |
| [V3.2-213](213-un-texte-d-ouverture-meme-sans-ia.md) | ☑ | Opus | **avec** | Un texte qui raconte le début de l'histoire, même quand l'IA se tait |

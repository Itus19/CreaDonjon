# 0126 — Un monde à soi pour chaque partie solo

**Date :** 2026-11-28
**Statut :** acceptée le 29 novembre 2026 : l'auteur a demandé de fusionner la PR #73 qui la porte (« fusionne ce qui doit l'être »). Tickets V3.2-89 et V3.2-90. Suite de l'ADR 0058 (un monde se copie) et de l'ADR 0124 (la suite dans le même monde).

## Contexte

L'auteur l'a décidé le 26 novembre : chaque partie a son monde et son wiki. Ce qu'une partie découvre, tue ou invente ne touche jamais une autre partie. Aujourd'hui, plusieurs parties peuvent partager un monde, et deux parties sur des mondes identiques tirent les mêmes gens (`deriveSeed(0, …)`). La copie de monde existe (`duplicateWorld`, ADR 0058), mais rien ne la lance à la création d'une partie.

## Options

1. **Jouer le monde source en place**, en séparant tout par campagne. Refusé : le wiki est la mémoire du moteur, une invention validée y devient une page (ADR 0104), et la mort d'un PNJ s'y écrit. Tout devrait se dédoubler par campagne.
2. **Copier le monde source à chaque partie** (retenu).
3. **Ne copier que ce qu'on touche** (copie paresseuse). Refusé pour l'instant : chaque lecture du wiki devrait savoir s'il faut lire la source ou la copie, alors que la copie entière d'un monde de l'auteur pèse quelques centaines de ko.

## Décision

1. **Une nouvelle partie part d'un monde source, toujours copié** (`startSoloGameWorld`, `src/server/services/worldExport.ts`), jamais joué en place. Le monde source peut être un monde de l'auteur, ou un monde vierge (rien à copier : la création ordinaire suffit). Une carte importée (V3.2-92) devient directement le monde de la partie qui l'importe, sans copie : personne d'autre ne la joue.
2. **Ce que la copie emporte : le wiki entier, secrets du MJ compris**, avec ses images et les règles du monde (« les règles suivent », ADR 0058). **Sauf** les fiches de PJ du monde source et la fiche « Groupe » de sa partie, avec leurs blocs, leurs révisions et leurs relations (`gameWorldCopy`, noyau pur) : la partie neuve crée son groupe, et son personnage passe par la création (V3.2-88). Rien de la partie source ne suit, comme avant : ni découvertes, ni scène, ni journal, ni membres, ni ce que savent les PNJ.
3. **La copie garde la trace de sa source, sans propagation** : `table_settings.source_world_id` de la campagne, comme `rulesets.copied_from_ruleset_id` (ADR 0106) mais sans colonne ni migration, puisqu'une partie et son monde vont ensemble. Un changement du monde source ne descend jamais dans une partie en cours.
4. **La graine du monde** (V3.2-90) vit au même endroit : `table_settings.world_seed`, tirée au hasard ou saisie, fixée à la création et absente du schéma d'écriture. Elle se mêle à la graine de chaque ville, entité et esquisse (`src/core/worldgen/gameSeed.ts`). `0` veut dire « aucune » et garde exactement les tirages d'avant.
5. **Une partie finie se supprime** pour faire de la place : c'est supprimer son monde, ce que l'accueil sait déjà faire (confirmation par le nom, cascade). Le monde source n'est pas touché.
6. **La suite d'une partie (ADR 0124, étape 2) reste dans le monde de la partie**, sans nouvelle copie : un nouveau personnage, un héritier ou un compagnon continuent là où le défunt a vécu. Comme ce monde n'est plus partagé, leurs écritures (la page du défunt, une tombe) ne touchent aucune autre partie.

## Conséquences

- **Coût** (`docs/QUOTAS.md` §4) : une copie d'Anteau pèse ≈ 370 ko, un monde de l'auteur quelques centaines de ko ; les 500 Mo de la base tiennent quelques centaines de parties. Supprimer les parties finies reste le geste pour faire de la place.
- **Le temps de la copie** reste court : les fiches s'insèrent en une fois (`createImportedEntities`, G-7b), puis les blocs, relations et révisions par lots.
- Une mention d'un PJ laissé, écrite dans la prose d'un autre bloc, devient un lien mort dans la copie : on ne réécrit pas le texte de l'auteur.
- Les parties qui partagent déjà un monde ne sont pas séparées d'office : elles gardent leur monde, et la séparation vaut pour les parties créées ensuite.
- Le point d'entrée de l'écran « Nouvelle partie » (V3.2-91) est `startSoloGameWorld` pour un monde source, `createWorldWithCampaign` pour un monde vierge ; les deux acceptent une graine.

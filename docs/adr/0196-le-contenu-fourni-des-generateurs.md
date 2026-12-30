# 0196 — Le contenu fourni des générateurs vit dans le code

**Date :** 2026-12-30
**Statut :** acceptée

## Contexte

Les générateurs de MJ (Taverne, PNJ, Noms, Échoppe, Butin, Météo) tirent sur des tables rangées dans l'entité « Générateurs de MJ » de chaque monde. Les tables écrites en septembre (V2-J15) n'existent plus : ni dans la base, ni dans les révisions, ni dans Git. Toutes les sections étaient vierges, l'outil rendait « {resultat} » ou « … », et un monde neuf aurait eu le même problème.

## Options

1. **Réécrire les tables en base**, monde par monde, par un script. À refaire pour chaque monde neuf, et tout se reperd si l'entité disparaît.
2. **Un contenu fourni dans le code**, que le monde peut remplacer. Présent partout d'emblée, versionné, sans migration.

## Décision

L'option 2. `src/core/generators/contenu/` porte les sections et les tables. Trois règles :

- **Ce que le MJ a écrit l'emporte** : une section qu'il a remplie, ou une table de même clé dans son monde. Le contenu fourni ne sert que là où il n'y a rien.
- **« Éditer les tables » copie dans le monde les seules tables de la section ouverte**, en `gm`. La copie se modifie ; le contenu fourni ne change pas. Une copie laissée telle quelle ne compte pas comme un choix du MJ.
- **Le solo garde ses propres figurants** tant que le MJ n'a rien retouché : un nom tiré dans la langue de la ville (V4-37) vaut mieux qu'une table générale. La carte des tavernes, elle, utilise le contenu fourni, même sans entité.

Le contenu est écrit pour le projet ; les objets magiques du butin sont ceux du SRD (CC-BY-4.0, `NOTICE.md`) et renvoient à leur fiche.

## Conséquences

- Aucune migration, aucune écriture en base tant que personne n'édite. Un tirage lit les blocs de l'entité une fois, au lieu d'une fois par table.
- Corriger le contenu fourni atteint tous les mondes, sauf les tables qu'un MJ a déjà ouvertes : elles sont à son monde.
- L'outil des tables lit donc deux endroits : `chercherAvecLeFourni` (`src/server/services/generators.ts`) est le seul qui les réunit.

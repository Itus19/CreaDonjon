# ☑ V4-149 — Le Nimbe sacré en entier : les dégâts radiants de l'aura, son soleil, le Périmètre sacré · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que V4-146 (le paladin complet, 10 décembre) a laissé du Nimbe sacré (Dévotion 20). L'activation, sa ressource (regagnée par un emplacement de niveau 5) et la Lumière vive sont jouées ; trois morceaux attendent.

**À faire.**
- **Dégâts radiants** : chaque fois qu'un ennemi débute son tour dans l'Aura de protection (3 m, 9 m avec Aura étendue), il subit Charisme + bonus de maîtrise de dégâts radiants. C'est une émanation qui suit son porteur et frappe au début du tour : à écrire sur la brique des zones qui durent (V4-108, ADR 0162), en solo (tour des PNJ) comme à la table.
- **Lumière du soleil** : une créature dans l'aura est « en plein soleil » (situation `in_sunlight`, Sensibilité au soleil), en solo et à la table. La pastille « Plein soleil » du combat (V4-146) le dit déjà pour tout le combat ; ici, seulement dans l'aura.
- **Périmètre sacré** : l'Avantage aux sauvegardes qu'impose un Fiélon ou un Mort-vivant. Une situation de sauvegarde neuve (E6, `situation.ts`), établie d'après le type de la créature source, là où le serveur la connaît (tour des PNJ, monstres à la table, sorts de PNJ).

**Critères d'acceptation**
- [x] Une goule qui débute son tour à 3 m d'un paladin de niveau 20 sous Nimbe sacré subit Charisme + maîtrise de dégâts radiants, en solo et à la table.
- [x] Le paladin sous Nimbe sacré sauvegarde avec l'Avantage contre le souffle d'un fiélon.
<<<<<<< HEAD
- [x] Le relevé régénéré donne le Nimbe sacré jouable.
=======
- [ ] Le relevé régénéré donne le Nimbe sacré jouable.
>>>>>>> 3c47ff031dc1215941982aca1c33374fc79c1f9d
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-146, V4-108 (PR 325), V4-131.

## Ce qui a été fait

- **Donnée** (`playable-2024.json`, `devotion-holy-nimbus`) : l'effet qui dure du Nimbe porte une zone (V4-108, ADR 0162) : émanation de 3 m qui suit le paladin (`anchor` `bearer`), touche ses ennemis, frappe au début de leur tour (`turn_start`) de `ability.cha + proficiency` dégâts radiants, figés à la pose (11 pour Charisme +5 et maîtrise +6, sans dé), et éclaire la zone de lumière du soleil (`scene.sunlight`). Le Périmètre sacré est un modificateur de l'effet : `save` `advantage` si `save_vs_creature_type` `fiend`, `undead`. Les trois lacunes du relevé tombent.
- **Aura étendue** (`modifiers-2024.json`) : deux retouches de plus sur le Nimbe, la taille de la zone (retouche neuve `durable_effect.<id>.zone_size`, `patches.ts`) et la Lumière vive à 9 m (`modifiers` `append`).
- **Noyau** : `zZoneScene.sunlight`, `sceneEn(...).sunlight` et `enPleinSoleilDansLesZones` (`zones.ts`) ; la condition fermée `save_vs_creature_type` (`primitives.ts`), lue par `conditionVaut` avec `FaitsDuJet.typesDeSource`, que `faitsDeSauvegarde` tire de `SourceDeSauvegarde.typesDeCreature` (`situation.ts`) ; `zonesDuPorteurADistance` et `pointADistance` lisent sans plan les zones qui suivent un porteur, à la distance d'une zone de combat (au contact 1,5 m, proche 9 m).
- **Table** : les coups au début du tour passaient déjà par la bascule (`zonesALaBascule`) ; l'attaque d'un monstre qui lit le soleil (Sensibilité au soleil) le lit aussi dans une zone (`enPleinSoleilParUneZone`, `targetedRoll.ts`) ; le monstre qui impose une sauvegarde (capacité, sort) porte son type dans la demande (`source.creature_types`, `saveRequest.ts`) et dans la sauvegarde que le MJ tranche (`monstresALaTable.ts`).
- **Solo** (`soloNpcTurns.ts`) : au début du tour de chaque PNJ, les coups des zones où il se tient (`coupsDeZoneAuDebutDuTour`, sauvegarde et dés du serveur), sur le plan comme sans plan ; le plein soleil d'une zone pour ses attaques ; son type dans la source des sauvegardes qu'il impose (touche, sorts, souffle, actions légendaires).
- **Tests** : `nimbeSacre.test.ts` (noyau, 13), `soloNpcTurnsNimbe.test.ts` (tour solo, 4) ; deux attentes complétées (`srdModifiersData`, `zonesQuiDurent` : la scène dit aussi le soleil).
- Aucune migration.

## Comblé avant la fusion (choix de l'auteur « Compléter d'abord », 14 décembre)

- **La zone est l'aura du paladin** (`zone.aura`, `zZoneBrick`) : elle s'éteint tant qu'il est Neutralisé ou porte un état qui l'inclut (`zonesAllumees`, lu par `zonesDesLignes` à la table et au tour des PNJ en solo, et sans plan en solo).
- **À la table sans plan** : une créature que le MJ dit « Dans l'aura de… » (`in_aura_of`) est dans le Nimbe : frappée au début de son tour (`zonesDitesPour`, `zonesALaBascule`) et en plein soleil (`enPleinSoleilParUneZone`). Deux jetons posés : le plan décide.
- **La pastille sur l'ennemi** (esquisse A, choisie par l'auteur le 14 décembre) : la pastille « Dans l'aura de… » de V4-146 s'offre aussi sur la ligne d'un adversaire, seulement pour un paladin dont le Nimbe est allumé (`porteursDAuraContreLesEnnemis` de `getCombatDetail`, `aurasADire`) ; planche `OutilsMJ` complétée.
- **La Sensibilité au soleil sur les tests** d'un PNJ en combat solo : se dégager d'une prise et se cacher (désavantage en plein soleil, dehors de jour ou dans le Nimbe). Les autres tests de créature : V4-190.
- Tests : `nimbeSacre.test.ts` (+4), `zonesDitesNimbe.test.ts` (3), `soloNpcTurnsNimbe.test.ts` (+1), `initiative.test.ts` (+1).

## Limites

- La Sensibilité au soleil sur les autres tests de créature : faite dans la même PR (V4-190).
- Après la fusion : réimporter le SRD (`npm run ingest:srd`) puis régénérer le relevé (`scripts/couverture-srd.ts`) pour cocher le troisième critère.

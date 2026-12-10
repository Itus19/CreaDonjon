# 0160 — La fiche de créature : vitesses typées, l'action qui se joue, la traduction qui ne change que les mots

**Statut** : proposée (V4-60, 10 décembre 2026)

## Contexte

Le SRD 2024 compte 316 monstres, 783 actions, et la table 11 créatures personnelles. `stat_block.speed` était du texte (« 12 m, vol 24 m (stationnaire) »), les actions de la prose que le moteur relisait par expressions en anglais seulement : une fiche PNJ affichée en français ne savait pas attaquer. Les traductions remplaçaient le bloc entier, et leurs dégâts recopiés par position se décalaient (le Dragon rouge : « Incantation » avant « Souffle de feu » dans l'ordre français). La fiche PNJ allégée (`statblock` d'entité) était une seconde forme. L'auteur a choisi le 10 décembre l'esquisse E : la structure de A (puces, caractéristiques en tableau soigné, une carte par action rangée par moment, légendaires en tableau) aux couleurs du parchemin.

## Décision

1. **`stat_block` passe en version 2** : `speed` devient `{ walk, burrow, climb, fly, swim }` en mètres (`{ value, unit: "m" }`), plus `hover` et `note` (ce que le texte disait et qui ne se lit pas). La v1 se relit par `statBlockV1ToV2` (`blockVersions.ts`), idempotente, parce que l'import SRD écrit toujours la version 1. Les variantes d'un profil en formules (V4-117) suivent.
2. **Chaque action porte un `id` stable et un `play` facultatif**, le jeu typé de l'action : `cost` (`action`, `bonus`, `reaction`, `legendary`), `legendary_cost`, `usage` (`recharge {min, max}` ou `per_day {times}`), `reach`, `range`, `targets`, `effects` (la charge d'effets commune, ADR 0152 : `attack`, `damage` avec sauvegarde, état…) et `multiattack` (des `id`). Le texte reste la règle affichée ; le moteur lit `play` d'abord, le texte ensuite (anglais, puis français officiel et personnel). Aucun troisième vocabulaire : l'attaque est l'effet `attack` de V4-104.
3. **Les actions bonus et les réactions vivent dans `actions`**, distinguées par `play.cost`, plutôt que dans deux blocs de plus. Les légendaires gardent leur bloc, avec `uses { count, lair_count }`. Un trait peut porter `usage` (« 3/jour »).
4. **Une traduction ne change que les mots** des blocs `actions`, `legendary_actions` et `traits` : `translatedBlockData` garde les nombres, `id` et `play` de la base et ne prend que le nom et le texte traduits, appariés par `id`, sinon par la signature des nombres (dés, DD, bonus, recharge), sinon dans l'ordre.
5. **La fiche PNJ allégée est une vue** : `statblockFromMonsterBlocks` la construit depuis la fiche de créature, avec `id`, `play` et `usage`, les réactions rangées à part. Le solo et la table font agir PNJ et monstres par les mêmes lectures (`actionDeFiche`, `npcAttackFromAction`, `npcSaveActionFromAction`, `multiattaqueDesActions`, ADR 0073).

## Conséquences

- L'import SRD écrit `id` et `play` (déduits du texte, ou des champs chiffrés du SRD 2014) ; `scripts/convertir-creatures-v4-60.ts` réécrit les fiches personnelles en base (30 blocs sur 11 créatures, aucune surcharge de monstre à convertir).
- 654 des 783 actions du SRD 2024 se jouent ; 213 monstres ont toutes leurs actions jouées. Monstres jouables au relevé : 53 → 103 sur 316.
- Le budget légendaire et la résistance légendaire restent à V4-115 ; les actions bonus, réactions et légendaires manquantes des données SRD 2024, avec leur traduction, à V4-134.
- L'éditeur de V4-63 devra saisir `speed` typé, `play` de chaque action, `usage` des traits et `uses` des légendaires.

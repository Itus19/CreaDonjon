# 0152 — Un seul vocabulaire d'effets : celui des aptitudes, étendu

**Date :** 2026-12-09
**Statut :** acceptée par l'auteur le 9 décembre 2026 (V4-61). Prolonge les ADR 0060 (la fondation des règles jouables), 0073 (effets par instance de combat) et 0100 (la couverture). Lignes directrices : `specs/editeur-de-fiche.md` §2 et §3.

## Contexte

Ce qu'une règle fait en jeu s'écrit de quatre façons (`specs/editeur-de-fiche.md` §1.1) : le `zEffect` des aptitudes (A), le bloc `effects` des sorts (B), les blocs `actions` et `traits` des monstres (C), `item_properties` et `charges` des objets (D). Un même effet a donc plusieurs codes : les PV temporaires de Simulacre de vie passent par `soloSpells.ts`, ceux d'une aptitude par `resolveEffectList` puis `applyEffects`. Les tickets V4-55 à V4-60 devaient chacun trancher la question ; on la tranche une fois, ici.

L'auteur a retenu le 9 décembre la recommandation des lignes directrices : le vocabulaire commun est le A, étendu. Le catalogue de V4-54 (`docs/briques-de-regles.md` §4) le confirme sur 213 règles : aucune brique ne demande un vocabulaire à part, et le nombre de types d'effet passe de 18 à 25, sous le plafond de trente.

## Options

**Le vocabulaire.** A — celui des aptitudes, étendu (**retenu** par l'auteur). B — un cinquième, neuf, qui remplacerait les quatre : tout réécrire, éditeur et conversion assistée compris, pour le même pouvoir d'expression.

**La forme du sort.**
- 1 — Le sort garde son bloc `effects`, en `schema_version` 2, dont le contenu est la **charge d'effets** commune : `targets`, `effects`, `durable_effects`, `variants`, sans le coût. Le coût vient de `spell_casting`. **Retenu.**
- 2 — Le sort porte un bloc `activation` comme une aptitude, son coût recopié à l'import : deux endroits diraient le temps d'incantation.

## Décision

1. **Le vocabulaire commun est le `zEffect`** (`src/core/rules/triggers.ts`), avec les cibles, l'effet qui dure et les variantes des activations. Il vit dans `src/core/schemas/rule-blocks/effectVocabulary.ts` : `zEffectTargets`, `zEffectList`, `zDurableEffect`, `zEffectPayload`. Le bloc `activation` s'en sert déjà ; les blocs des autres familles s'en serviront.
2. **Une charge d'effets, une exécution.** `runEffectList` (`src/core/rules/effectList.ts`) résout une liste d'effets pour chaque cible (une sauvegarde chacune, les dés du `Rng` injecté) et ancre les effets qui durent. `planActivation` l'appelle ; `castSpell` l'appellera en V4-55, l'action d'un monstre en V4-104, l'objet en V4-59. Ensuite, `applyEffects` (`turn.ts`) est le seul code qui applique un effet résolu à l'état du tour.
3. **Le sort : option 1.** Le bloc `effects` v2 a la forme de `zEffectPayload`. Son nom, `REQUIRED_BLOCKS` et la mise en page `formula_list` ne bougent pas. V4-55 écrit la fonction `effects` v1 → v2 et la branche.
4. **Portée, zone, durée : une forme chacune**, celles que l'activation emploie déjà, qui deviennent les primitives `Range`, `Area`, `Duration` de `specs/regles-blocs.md` §3 : la portée en mètres (`{ value, unit: "m" }`), la zone géométrique (`{ shape, size, width?, origin }`, en mètres), la durée de l'effet qui dure (`round`, `minute`, `hour`, `day`, jusqu'à la fin d'un tour, jusqu'au repos, permanente) avec sa concentration. Les primitives lâches d'aujourd'hui (`type: string`) se resserrent quand un premier bloc de famille les emploie (V4-55). Plus de texte libre relu par le moteur : `castingCost`, `spellDurationRounds` et `spellAreaFromRaw`, qui relisent du texte, partent avec V4-55.
5. **Les champs propres à un sort.** `grant: temp_hp` devient l'effet `temp_hp`. `repeat_save` devient celui de l'effet qui dure. `described` devient `narrate_hint`, la seule brique « effet seulement décrit ». `detect` devient l'effet « révéler » (C16, V4-112). `damage_type_choice` et `leap` ne servent qu'un sort chacun dans le corpus jouable (Orbe chromatique) : sous la règle des trois, ils deviennent une variante par type de dégâts pour le premier, et un effet décrit avec une ligne `coverage` pour le second, tant qu'une troisième règle n'en a pas besoin.
6. **Une zone sans plan.** La zone d'une fiche reste géométrique. Le moteur la traduit pour la scène par **une seule fonction du noyau** : avec des positions, `areaTargets` (`geometry.ts`, ADR 0077) ; sans plan (ADR 0132 : un plan seulement à la demande), la règle déjà jouée par les PNJ (`ciblesDeZone`, `npcSpells.ts`) : la cible visée, et, si elle est au contact du personnage, tous les adversaires du lanceur au contact ; les alliés du lanceur ne sont jamais pris, faute de savoir où ils sont. V4-55 en fait la fonction commune `areaTargetsInScene` et y branche les sorts du personnage, qui choisissent aujourd'hui leurs cibles à la main.
7. **Relire les anciennes fiches.** Chaque bloc a un `schema_version`. `upgradeBlockData` (`src/core/schemas/rule-blocks/blockVersions.ts`) enchaîne les fonctions pures `vN → vN+1` d'un bloc jusqu'à sa version courante ; une version plus récente que le code, ou un maillon manquant, est un refus nommé, jamais une lecture devinée. La résolution d'une fiche (`rules.ts`) relit chaque bloc de base par elle avant les surcharges ; tout ce qui écrit écrit la version courante (`currentBlockVersion`). Aucune famille n'a encore de version 2 : le mécanisme est en place et testé. Le ticket qui change un bloc apporte, dans la même PR, sa fonction de relecture, l'import SRD dans la nouvelle forme, et un script (simulation par défaut, `--write` pour écrire) qui réécrit les entrées maison et les surcharges des variantes et liste ce qu'il ne sait pas convertir. Les sauvegardes de partie (ADR 0140) gardent leurs lignes exactes : elles se relisent par le même chemin. Les clés des fiches, des ressources et des activations ne changent jamais.

## Les doublons qui restent, et qui les retire

| Doublon | Où | Retiré par |
|---|---|---|
| Les sorts du personnage en solo calculent dégâts, soins, PV temporaires et sauvegarde selon un « genre » | `soloSpells.ts`, `spellCast.ts` (`spellGenre`) | V4-55 |
| Les sorts à la table lisent le bloc `effects` v1 | `characterActions.ts` | V4-55 |
| Les sorts des PNJ, leur zone sans plan | `npcSpellCasting.ts`, `npcSpells.ts` (`ciblesDeZone`) | V4-55 (V4-104 pour l'attaque de sort) |
| Les attaques des monstres sont relues dans la prose du bloc `actions` | `npcRolls.ts` (`npcAttackFromAction`) | V4-104, puis V4-60 |
| Les dégâts, la sauvegarde et les charges d'un objet | `item_properties`, `charges` | V4-111, puis V4-59 |
| Les états : effets écrits en dur, bloc `condition_effects` en prose | `condition_effects` ; V4-105 a écrit les quinze états en briques (`etats.ts`, `SRD_CONDITION_EFFECTS`), `empecheDAgir` les lit | V4-56 (les fiches d'états) |

## Conséquences

- V4-55 à V4-60 ne prennent plus de décision de vocabulaire : chacun convertit sa famille vers la charge d'effets, avec sa fonction de relecture.
- Les briques nouvelles du catalogue (V4-104 à V4-117) s'ajoutent au `zEffect` ou à l'effet qui dure, et nulle part ailleurs.
- Aucun comportement ne change dans ce ticket : `planActivation` délègue à `runEffectList`, les blocs restent en version 1, la couverture du SRD ne bouge pas.
- Coût (`docs/QUOTAS.md`) : rien. Aucune requête de plus ; la relecture est un calcul sur des lignes déjà lues.

## Suivi

- **10 décembre 2026 (V4-120).** Les trois lanceurs de sorts (solo, table, PNJ) passent par `runEffectList`. Deux options s'y ajoutent : `sharedDice` (les dés d'un sort lancés une fois pour tout le lancer, les sous-arbres identiques du même effet et du même type recevant le même total) et `attackVerdict` (suivre la branche d'une attaque déjà lancée). `chargeDuSort` prépare la charge au lancer (variante, type transmuté, montée en puissance). `ciblesDeZone` est devenue `areaTargetsInScene` ; le sort de zone d'un personnage la lit sur le plan quand il y a des positions, alliés et lanceur compris. Les trois premières lignes du tableau des doublons sont retirées ; le sort de zone d'un personnage à la table, sur plusieurs cibles, attend V4-144.

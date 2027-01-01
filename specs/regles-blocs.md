# Spécification — Blocs de règles

**Version :** 0.1 — 29 juillet 2026
**Statut :** Conception arrêtée. Remplace le modèle `structured_data` monolithique
**Amende :** `Spec_Couche_Regles_v0_1.md` §1.2 et §3 · `Phase0_Schema_Technique_v0_5.md` §9

---

## 0. Ce qui ne va pas dans le modèle précédent

`Spec_Couche_Regles_v0_1.md` définissait `structured_data` comme un objet unique dont la forme dépend de `entry_type`. Quinze types d'entrées, quinze formes sans structure commune.

Trois défauts concrets :

1. **Une classe n'entre pas dedans.** Sa table de progression, ses maîtrises, sa progression d'incantation et ses aptitudes par niveau n'ont pas la même nature. Les empiler dans un objet plat produit un objet illisible et impossible à afficher proprement.
2. **Aucune extensibilité.** Un système maison introduisant une notion inconnue (une jauge de corruption, un rang de guilde) n'a nulle part où la mettre. Il faudrait modifier le schéma du type d'entrée — c'est-à-dire modifier le code de l'application pour ajouter une règle.
3. **L'oubli est silencieux.** Rien ne signale qu'une classe n'a pas de table de progression. Un objet incomplet reste un objet valide.

Le modèle proposé ci-dessous — **une fiche de règle est un conteneur de blocs typés** — corrige les trois. C'est le même principe que les entités du wiki, et c'est ce qui rend l'affirmation « le wiki et le moteur de règles ne sont pas deux systèmes » vraie dans le code, pas seulement dans le document.

---

## 1. Une question à trancher d'abord : une règle est-elle une entité ?

La version la plus radicale de l'idée serait de supprimer `ruleset_entries` et de faire des règles des lignes de `entities`. Tentant : une seule table, un seul éditeur, un seul système de révisions.

**Recommandation : non.** Même motif, tables distinctes.

| Raison | Détail |
|---|---|
| Cycle de vie | Une entité est modifiée en place avec un historique. Une règle appartient à un ruleset versionné, figé à la publication, avec un mécanisme de surcharge. Deux modèles incompatibles. |
| Portée | Une entité appartient à un monde (`world_id not null`). Une règle est partagée entre tous les mondes. Fusionner imposerait `world_id` nullable — ce qui affaiblit **toutes** les politiques RLS, la brique la plus sensible du projet. |
| Protection | `is_official_base` verrouille les règles officielles. Les entités n'ont rien de tel et n'en ont pas besoin. |
| Volume | Deux mille entrées SRD dans la table qui porte aussi la recherche narrative de chaque monde. |

**Ce qui est partagé, en revanche, c'est le code :** l'éditeur de blocs, le rendu, le registre de schémas Zod, le détecteur de liens. C'est là que se trouve le vrai bénéfice de l'unification — pas dans la table.

---

## 2. L'enveloppe commune

Tout bloc de règle, quel que soit son type, a la même enveloppe. C'est elle qui produit la standardisation.

```json
{
  "block_type": "spell_casting",
  "schema_version": 1,
  "display": { "label": "Incantation", "layout": "key_values", "collapsed": false },
  "data": { }
}
```

| Champ | Rôle |
|---|---|
| `block_type` | détermine le schéma Zod de `data` — contrat pour le moteur |
| `schema_version` | permet de faire évoluer la forme sans deviner à la lecture |
| `display.label` | titre affiché, traduisible |
| `display.layout` | l'une des six mises en page (§4) |
| `data` | typé, validé, jamais libre |

**Le point non négociable : `data` est typé.** Un bloc de wiki peut contenir n'importe quoi, un humain le lit. Un bloc de règle est exécuté : le moteur demande le bloc `weapon` d'une entrée et doit recevoir une forme garantie. Sans typage, `resolveAction` devient une exploration hasardeuse et le moteur cesse d'être déterministe.

---

## 3. Le vocabulaire de primitives

Ce n'est pas d'avoir les mêmes champs qui rend les blocs semblables — c'est d'être bâtis avec les mêmes briques. Toutes les valeurs de tous les blocs se composent à partir de ce vocabulaire, et de lui seul.

| Primitive | Forme | Exemple |
|---|---|---|
| `Quantity` | `{ value, unit }` | `{ "value": 45, "unit": "m" }` |
| `Formula` | AST (§20 du schéma) | `{ "op":"dice","count":8,"faces":6 }` |
| `Reference` | `{ kind, key }` | `{ "kind":"rule","key":"saving_throw" }` |
| `Duration` | `{ type, value?, concentration? }` | `{ "type":"minutes","value":10 }` |
| `Range` | `{ type, distance? }` | `{ "type":"point","distance":{...} }` |
| `Area` | `{ shape, size }` | `{ "shape":"sphere","size":{...} }` |
| `Choice` | `{ id, prompt, count, from, grants }` | voir §B2 de la spec personnage |
| `Modifier` | `{ target, op, value, layer, stacking }` | voir §B4 de la spec personnage |
| `Grant` | `{ feature? , choice?, resource? }` | `{ "feature":"rage" }` |
| `Localized` | `{ [locale]: string }` | `{ "fr":"Rage","en":"Rage" }` |

**Portée, zone, durée (ADR 0152, V4-61).** Une seule forme chacune dans tout le code, celles du vocabulaire commun (`src/core/schemas/rule-blocks/effectVocabulary.ts`) : la portée en mètres `{ value, unit: "m" }` (`zEffectRange`), la zone géométrique `{ shape, size, width?, origin }` en mètres (`zEffectArea`), la durée d'un effet qui dure (`zEffectDuration` : `round`, `minute`, `hour`, `day`, jusqu'à la fin d'un tour, jusqu'au repos, permanente) avec sa concentration. Les formes lâches `Range`, `Area`, `Duration` de `primitives.ts` se resserrent sur elles quand un bloc de famille les emploie (V4-55). Le moteur ne relit plus de texte libre pour une grandeur.

Ajouter une primitive est une décision d'architecture, à consigner en ADR. Dix primitives suffisent à décrire la 5e entière ; si la liste dérive vers trente, c'est qu'on modélise mal.

**Bénéfice direct :** les unités sont toujours explicites. Le SRD est en pieds, l'interface en mètres. Stocker `45` sans unité garantit une erreur de conversion un jour ; stocker `Quantity` la rend impossible.

---

## 4. Les six mises en page

Un bloc déclare comment il veut être affiché. Le rendu comporte six composants, pas un par type de bloc.

| Layout | Usage | Exemple |
|---|---|---|
| `key_values` | paires étiquette/valeur en cartes courtes | portée, zone, dé de vie |
| `progression_table` | table à colonnes déclarées | montée de niveau d'une classe |
| `formula_list` | effets avec formule et trace | dégâts, sauvegardes |
| `prose` | segments narratifs avec visibilité | description, précisions |
| `chips` | liste courte d'éléments cliquables | maîtrises, renvois, mots-clés |
| `table` | table générique | équipement de départ, tableau maison |

C'est ce qui garantit que toutes les fiches se ressemblent sans avoir à dessiner chacune. Un nouveau type de bloc réutilise une mise en page existante ; s'il en réclame une septième, la question à poser est d'abord « pourquoi ».

---

## 5. Le catalogue de blocs

**Ne pas définir les vingt d'un coup.** Cinq blocs plus l'échappatoire couvrent 90 % du SRD. Le reste vient quand un cas concret le réclame — règle des trois.

### V1 — à construire

| Bloc | Layout | Contenu |
|---|---|---|
| `description` | `prose` | segments narratifs, visibilité par segment |
| `spell_casting` | `key_values` | v2 (V4-55) : niveau, école, classes, temps (`unit`, `amount`, `trigger`), portée (`kind`, mètres), zone (`EffectArea`, mètres), composantes, matériau (`text`, `cost_gp`, `consumed`), durée (`unit`, `amount`), concentration, rituel, recette (V5-32 : `cost`, `skills`, `found_by`) |
| `effects` | `formula_list` | v2 (V4-55) : la charge d'effets commune (ADR 0152) — cibles, effets, effets qui durent, variantes |
| `scaling` | `progression_table` | montée en puissance (§6) |
| `class_progression` | `progression_table` | table de niveaux (§7) |
| `custom_table` | `table` | **l'échappatoire** — colonnes et lignes libres |

`custom_table` doit exister **dès le premier jour**. C'est ce qui permet à quelqu'un de saisir une notion que personne n'avait prévue sans attendre qu'on définisse un type de bloc. Sans échappatoire, la modularité est théorique.

### V2 et au-delà — à ne pas construire maintenant

`class_basics`, `weapon`, `armor`, `item_properties`, `charges`, `stat_block`, `actions`, `traits`, `spellcasting_progression`, `subclass_slot`.

**Le bloc `skill`** (V5-20 à V5-22, `specs/regles-sans-classes.md` §2), porté par une entrée de type `skill` : `family` ; `core` (l'une des quatre compétences de fond : `vigor`, `reflexes`, `will`, `power`) ; `tools` (V5-50 : les clés des outils qu'elle apprend) ; `trains` (le fond qui reçoit un quart de ses heures) ; `checks` (les tests du SRD qu'elle couvre) ; `weapons` (les armes de son groupe) ; `roles` (`shield`, `armor`, `unarmed`) ; `trades` (V5-47 : les débuts des métiers qui en vivent, pour les PNJ) ; `book_max` (le niveau où un livre n'apprend plus) ; `techniques` (`{ feature, tiers: [{ level, class_level, columns? }] }`, une aptitude citée par sa clé, jamais recopiée). Les fiches elles-mêmes sont des données du ruleset de l'auteur, jamais dans Git.

**La magie d'une compétence** (V5-30, V5-31, `src/core/schemas/rule-blocks/magicBlocks.ts`), dans le bloc `skill` : `magic.kind` vaut `element` (ses types de dégâts, la compétence de fond qui lui résiste, les pouvoirs qu'il ouvre, ses états, ses mélanges écrits sur l'un des deux éléments), `intention` (son verbe) ou `well` (la table du contrecoup). Le rôle `channeling` désigne la compétence dont le bloc `resources` est la réserve de points.

**Les blocs `gift` et `origin`** (V5-25, `specs/regles-sans-classes.md` §5, `src/core/schemas/rule-blocks/birthBlocks.ts`), portés par des entrées de mêmes noms. `gift` : un don ou une tare (`kind`, `cost`), de lignée (`lineage`) ou tiré au sort (`drawn`), ce qu'il faut nommer (`choose`), et ce qu'il change à l'apprentissage et à la lecture (`learning`, `sources`, `caps`, `day_hours`, `missing_share`, `vigor_hp`, `channeling_points`, `opens_channeling`, `lifespan`) ; un avantage, une initiative ou un sens restent dans les blocs `modifiers`, `activation` et `resources` de la même fiche. `origin` : `milieu`, `skills` (nommée, à choisir, ou le fond d'une autre), `literate`, `lifestyle`, `goods`, et ce que le lieu doit avoir (`trades`, `needs`, `raised_by`). L'espèce cite les siens dans `species_traits.gifts`.

**Le bloc `creature_template`** (V5-44, `specs/regles-sans-classes.md` §9, `src/core/schemas/rule-blocks/creatureTemplate.ts`), porté par une entrée du même nom : un gabarit (`kind: "template"`) ou un trait d'élite (`"elite"`). `epithet` le nomme, `weight` règle son tirage, `fits` et `groups` disent à quoi il va et ce qu'il exclut, `challenge_steps` monte le facteur de puissance, `born` dit où il naît souvent, seulement ou jamais (V5-46), `save_damage` multiplie les dés des sauvegardes (un souffle), et le reste change le bloc de la base. Ses `values` nomment des formules que ses textes reprennent (« {burn} »). Ce qu'il ajoute à la créature vit dans les blocs `traits`, `actions` et `legendary_actions` de la même fiche.

### Règles de personnage (V3.1-115, ADR 0046)

| Bloc | Layout | Contenu |
|---|---|---|
| `character_rules` | `key_values` | les règles de personnage du ruleset : `level_cap`, `ability_score_cap`, `ability_generation` (`standard_array`, `point_buy`, `roll`), `encumbrance` (capacité et paliers, en livres par point de Force), `sell_ratio`, `multiclass_spell_slots`, `starting_at_higher_level` (par palier : `gold`, `gold_roll`, `magic_item_picks`) |
| `choices` | `key_values` | les choix que la fiche laisse au joueur (`grants`, `zChoiceGrant` : `id`, `label`, `count`, `at_level`, `refresh`, `from`) et les réponses qu'elle impose à une autre fiche (`presets`) — V3.1-116 |

Porté par **une** fiche par ruleset, `character-rules` (type `rule`), surchargée champ par champ par une variante. Le code n'a aucune valeur de repli : sans fiche, l'écran et la fiche de personnage le disent. Les rulesets officiels la reçoivent de `data/srd/character-rules.json` à l'import. `class_basics` porte aussi `multiclass_prerequisites` (`all` / `any` de `{ ability, min }`) et `suggested_abilities`, lus du SRD. Depuis V4-63 (PR 7), le moteur lit d'une classe son dé de vie, ses sauvegardes et ses maîtrises dans `class_basics`, sa caractéristique d'incantation dans `spellcasting_progression`, et ses compétences à choisir dans `class_basics.skill_choices` (`{ count, options }`) ; les données d'origine du SRD ne servent plus que de repli.

### La fiche d'objet (V4-59, ADR 0157)

Fiche minimale inchangée : `item_properties` pour `item`, `magic_item` et `mount` (`REQUIRED_BLOCKS`), qui suffit à toutes les fiches d'objet du SRD et de la table comme identité. Ce que l'objet fait vient en blocs facultatifs, les mêmes que les aptitudes : `resources` (les charges), `activation` (« lance un sort » : un effet `cast_spell`), `modifiers` (+1 à la CA, +1 « avec cette arme »).

| Champ | Contenu |
|---|---|
| `item_properties.requires_attunement` | l'objet ne compte que lié ; posé par l'import dès qu'une restriction existe |
| `item_properties.attunement_restriction` | le libellé de la restriction, en texte |
| `item_properties.attunement_by` | ce que le moteur sait juger : `classes` (clés de classe) ou `spellcaster` ; absent, la restriction reste du texte et ne bloque rien |
| `item_properties.receives` | `weapon`, `armor` ou `spell` : ce que la fiche reçoit quand on l'obtient (Arme +1, Armure +1, Parchemin de sort) |
| `item_properties.damage`, `save` | seulement les sept pièces d'équipement qu'on jette ou qu'on pose, en attendant V4-132 |
| `cast_spell.level`, `dc`, `attack_bonus` | le niveau (formule qui lit `amount`), le DD et l'attaque fixes (formules qui lisent `spell.level`) d'un sort lancé par un objet |
| `cast_spell.spell = "@inscribed"` | le sort inscrit sur la ligne d'inventaire (`spell`) ; `on_class_list`, `too_high_check` : les conditions du parchemin |
| ligne d'inventaire `magic`, `spell` | la fiche magique posée sur sa base (`ref` garde l'épée longue), le sort inscrit |
| condition `when.this_item` | un modificateur d'attaque ou de dégâts qui ne vaut que pour les jets faits avec cet objet |

### La fiche de créature (V4-60, ADR 0160)

Fiche minimale inchangée : `stat_block` et `actions` pour `monster` (`REQUIRED_BLOCKS`). Elle couvre entièrement les 316 monstres du SRD 2024 et les 3 créatures convoquées de `data/srd/summoned-creatures-2024.json` ; `traits` et `legendary_actions` sont facultatifs. La fiche PNJ allégée (`statblock` d'entité) en est une vue, construite par `statblockFromMonsterBlocks`.

| Champ | Contenu |
|---|---|
| `stat_block.speed` (v2) | `walk`, `burrow`, `climb`, `fly`, `swim` en mètres (`{ value, unit: "m" }`), `hover`, `note` (le reste du texte) ; la v1 en texte se relit par `statBlockV1ToV2` |
| `actions[].id` | clé stable de l'action (`souffle-de-feu`), citée par la multiattaque, la recharge et la traduction |
| `actions[].play.cost` | `action`, `bonus`, `reaction` ou `legendary` : les actions bonus et les réactions vivent dans `actions` |
| `actions[].play.usage` | `recharge { min, max }` (5-6) ou `per_day { times }` |
| `actions[].play.effects`, `targets`, `reach`, `range` | la charge d'effets commune (attaque, dégâts avec sauvegarde, état) ; allonge et portée en mètres |
| `actions[].play.multiattack` | la multiattaque, en `id` d'actions |
| `actions[].play.spellcasting` | l'incantation (V4-135) : `ability`, `dc`, `attack_bonus`, `no_material`, `spells` (`key`, `uses` : `null` à volonté, `level`) |
| `actions[].play.takes` | une action commune prise par l'action (V4-139) : `dash`, `disengage`, `hide`, `dodge` |
| `actions[].play.moves` | un déplacement (V4-139) : `metres` ou `speed_fraction` (1 ou 0,5), `teleport`, `toward_enemy` |
| `actions[].play.no_combat_effect` | `true` : sans effet en combat, le récit la dit (changer de forme sans changer de profil, s'enflammer ; V4-140) |
| `traits[].id`, `usage` | un trait à usages (« 3/jour ») |
| `legendary_actions.uses` | `count` (3), `lair_count` (4 dans le repaire) ; chaque action garde `play.legendary_cost` |

Une traduction (`ruleset_entry_translations`) ne change que le nom et le texte de `actions`, `legendary_actions` et `traits` ; les nombres, `id` et `play` viennent de la base. Pour le SRD 2024, les actions bonus, réactions et légendaires traduites viennent de `data/srd/monstres-actions-fr-2024.json`, avec l'`id` de l'entrée anglaise (V4-135). Sans `play`, le moteur lit le texte, en anglais ou en français.

### Règles jouables (V3.1-129/130, ADR 0060 et 0073)

| Bloc | Layout | Contenu |
|---|---|---|
| `resources` | `key_values` | les ressources qu'une règle déclare : `key` (unique dans le ruleset, dépensée par d'autres fiches), `label`, `max` (formule : `column.<clé>`, `class.level`, `level`, `ability.*`, `proficiency`), `recharge` (`short_rest`, `short_rest_one`, `long_rest`, `dawn`, `never`). Calculées par `characterSheet()`, jamais copiées sur le personnage |
| `activation` | `key_values` | « cette règle se joue » : `activations` (`id`, `label`, `requires`, `cost` — action et ressources —, `targets`, `effects` du vocabulaire des déclencheurs, `variants`) et `durable_effects` (`conditions`, `modifiers`, `duration`, `concentration`, `ends_on`, `token`). Un `apply_effect` vise un effet du même bloc |
| `coverage` | `key_values` | ce que la fiche ne sait pas encore jouer : `gaps` (`text`, `missing`). Jouable, partielle ou non évaluée : calculé, jamais stocké |

Chaque brique peut citer le passage du texte de la règle dont elle vient (V3.1-132) : `passage` sur une ressource et sur un effet qui dure, `passages` sur une activation, indexés par le chemin de la brique (`cost`, `targets`, `effects.0`, `effects.0.on_fail.0`, `variants.1.effects.0` — `brickPaths`). Facultatif ; un passage qui ne désigne aucune brique est refusé. L'éditeur écrit ces trois blocs en surcharge dans la variante active du monde (`replace_block` si la règle d'en dessous a le bloc, sinon `add_block` ; `remove_block` pour le retirer), jamais dans l'officielle.

La valeur d'un modificateur (blocs `modifiers`, effets qui durent) est un nombre ou une formule (ADR 0074, V3.1-155) : `max(1, {ability.cha})`, `{column.<clé>}`, `10 + {ability.dex} + {ability.con}`. Un dé (`1d4`) est un dé de bonus, lancé par le serveur à chaque jet, permis seulement sur une cible de jet (attaque, dégâts, sauvegarde, test). Le nombre et la taille des dés acceptent aussi une formule (`ceil({class.level} / 2)d6`).

Pour le SRD 2024, ces trois blocs s'écrivent à la main dans `data/srd/playable-2024.json` (V3.1-133), lu et validé par `ingest-srd` comme les déclencheurs : une règle qui attend un chantier suivant y reçoit un bloc `coverage` plutôt qu'une activation incomplète.

Un effet qui dure s'écrit dans `entity_active_effects` (SCHEMA.md §12.2) : par le PJ, ou par l'instance de combat pour toute autre créature (ADR 0073).

**Le vocabulaire commun (ADR 0152, V4-61).** Les cibles, les effets, les effets qui durent et les variantes d'une activation forment la **charge d'effets** (`zEffectPayload`, `effectVocabulary.ts`), que toutes les familles emploieront : le bloc `effects` des sorts en prend la forme en `schema_version` 2 (V4-55), sans le coût, qui reste dans `spell_casting` ; l'action d'une créature (V4-104, V4-60) et l'objet (V4-111, V4-59) suivront. Une seule exécution, `runEffectList` (`src/core/rules/effectList.ts`). Les doublons qui restent et le ticket qui retire chacun : ADR 0152.

**Relire une ancienne forme (ADR 0152 §7).** Un bloc qui change de forme déclare sa version courante et une fonction pure `vN → vN+1` dans `blockVersions.ts`, qui reçoit aussi les autres blocs bruts de la fiche (une donnée de la v2 peut venir d'un voisin en v1). La résolution d'une fiche relit chaque bloc de base jusqu'à la version courante avant les surcharges ; un bloc d'une version inconnue est écarté et signalé (`rejectedBlocks`). `spell_casting` et `effects` sont en version 2 depuis V4-55.

**La fiche de sort standard (V4-55).** Quatre blocs au plus : `description` (le texte entier), `spell_casting` v2 (le coût et le cadre, données typées en mètres, classes comprises : la création de personnage ne lit plus `custom_table`), `effects` v2 (la charge d'effets), `scaling` (affiché en « tableau soigné » : palier de base en or, ajout et moyenne de chaque palier). Conventions propres au sort, vérifiées par le schéma : la portée et la zone ne se répètent pas dans `targets` (elles vivent dans `spell_casting`) ; `targets.filter` porte les types de créature visés ou exclus (brique B3, partielle) ; le DD est la référence `spell_save_dc` et le bonus d'attaque `spell_attack_bonus`, lus dans les nombres du lanceur. Seule exception à « aucun champ pour un seul sort » : `leap` (Orbe chromatique, brique étroite H14). L'effet `reveal` (C16, forme minimale `what: "magic"`) sert la Détection de la magie. Une fiche maison ou une surcharge écrite avant V4-55 se relit par `readUnversionedSpellBlock` ; `scripts/convertir-fiches-de-sort-v2.ts` la réécrit en base. L'import SRD passe par une fonction Postgres qui ne pose pas `schema_version` : la relecture laisse donc passer telle quelle une donnée déjà en forme 2.

**La créature convoquée (V4-117, brique C15).** Une créature qu'un sort ou une aptitude convoque est une fiche de créature à part (type `monster`, bloc `stat_block`), citée par l'effet `summon` ; le sort n'en recopie rien. Quand ses nombres suivent le niveau du sort ou ceux du lanceur, `stat_block.profile_formulas` les porte en formules (`armor_class`, `hit_points`, `proficiency_bonus`, `attack_bonus`, `save_dc`, `multiattack_count`), avec `base_level`, le niveau auquel valent les nombres fixes de la fiche. `creatureProfile` (noyau) les évalue au lancer avec `slot.level` et les nombres du lanceur, que l'effet `summon` résolu transporte (`caster_numbers`) ; les dés comptent leur moyenne. Le résultat ne vit que sur la ligne de combat de la créature (règle 16). La fiche du sort en montre une carte compacte avec un sélecteur d'emplacement et un lien vers la fiche entière (esquisse A de l'auteur, 9 décembre). Au SRD : l'esprit draconique (Convocation de dragon) et la monture d'outre-monde (Appel de destrier), dans `data/srd/summoned-creatures-2024.json`.

**Les variantes d'une créature convoquée (V4-121).** Une créature qui prend une forme au choix du lanceur (air, terre, eau, feu ; démon, diable, yugoloth…) porte ses formes dans `profile_formulas.variants` : chacune a un `id`, un libellé, et peut remplacer la CA ou les PV de la formule commune, ajouter des déplacements, des résistances ou des immunités, imposer un type de dégâts, et garder pour elle les traits et les actions qu'elle nomme (une entrée qu'aucune variante ne nomme est commune ; `entreesDeLaVariante`). Le sort choisit la forme par une variante de son activation, dont l'effet `summon` porte `variant`. La carte du sort montre une rangée « Variante » au-dessus de l'emplacement (esquisse A de l'auteur, 9 décembre). En solo, la forme nommée dans la phrase l'emporte, sinon la première. Les esprits du Manuel saisis en texte passent dans cette forme par `scripts/convertir-esprits-convoques.ts` (`espritDuTexte`, lecture fermée du français des fiches ; le texte reste en base).

**Les formes au choix d'une convocation (V4-122).** Quand la créature elle-même se choisit au lancer (Appel de familier : chauve-souris, chat… ou une autre bête de FP 0), l'effet `summon` porte `creature_choices` : `keys`, la liste fermée des fiches, et `other` (facultatif), qui admet toute créature d'un type (`creature_type`) et d'un FP au plus `cr_max`, lus sur sa fiche. `creature` reste la forme par défaut (celle d'un lancer sans choix, comme le Compagnon sauvage). Le serveur vérifie le choix (`creatureAdmise`) puis remplace la créature avant la résolution (`avecLaCreatureChoisie`). `replaces: true` dit « une seule à la fois » : la créature que la même règle avait déjà convoquée quitte le combat. La fiche du sort montre une rangée de formes et la carte de celle choisie (esquisse A de l'auteur, 9 décembre).

**La fiche de don, d'aptitude et d'état standard (V4-56, ADR 0153).** Un don, une aptitude de classe, un trait d'espèce, un style de combat et une faveur épique sont des entrées `feature` ; un état est une entrée `condition`. Deux blocs nouveaux ou refondus :

| Bloc | Layout | Contenu |
|---|---|---|
| `feat` | `chips` | l'identité d'un don : `category` (`origin`, `general`, `fighting-style`, `epic-boon`) et `repeatable` (facultatif ; `distinct_choice` nomme le choix qui doit changer à chaque prise, par exemple `list` pour l'Initié à la magie). La création de personnage lit la catégorie ici (`listFeatKeysByCategory`), plus dans le texte |
| `prerequisites` | `chips` | v2 : `all`, une liste de conditions toutes requises — `level` (`min`), `ability` (`any` de `{ ability, min }`), `capability` (`spellcasting`, `pact_magic`, `fighting_style`), `armor_training` (`light`, `medium`, `heavy`, `shield`), et `text`, l'échappatoire que le moteur ne juge pas. La v1 (liste de textes) se relit par `prerequisitesV1ToV2` (`featBlocks.ts`) |

L'augmentation de caractéristique d'un don n'est pas un bloc : c'est un choix `ability` du bloc `choices` avec `increase` (`amount` 1 ou 2, `max` jusqu'à 30), qui pose un modificateur portant un plafond (`Modifier.cap`) ; le plafond de la fiche est le plus haut entre celui du ruleset et ceux des modificateurs (les faveurs épiques montent à 30). La création de personnage juge les prérequis d'un don choisi (`unmetPrerequisites`, `prerequisites.ts`) sur la fiche calculée sans ce don, refuse aussi un don déjà pris qui ne se reprend pas, et dit chaque fois pourquoi ; la fiche du serveur, elle, avertit seulement. Un état garde `condition_effects` et y gagne `effect`, l'effet qui dure en briques D8 à D10 (V4-105) : la fiche de l'état l'affiche en phrases (`phrasesDEtat`), et le moteur le lira sur la fiche plutôt que dans `SRD_CONDITION_EFFECTS` avec V4-124. La fiche minimale : `feature` exige `feat` quand le texte d'origine nomme une catégorie de don (`requiredBlocks.ts`), rien d'autre. Une fiche maison ou une surcharge écrite avant V4-56 se relit par la v1 ; `scripts/convertir-fiches-de-don-v4-56.ts` la réécrit en base.

**La fiche de classe et de sous-classe standard (V4-57, ADR 0155).** Une classe garde ses blocs (`class_basics`, `class_progression`, `subclass_slot`, `spellcasting_progression`, `class_equipment`) et cite ses aptitudes par renvoi. Une sous-classe fait désormais de même :

| Bloc | Layout | Contenu |
|---|---|---|
| `subclass_features` | `progression_table` | v2 : `features`, des renvois `{ feature, level }` vers des fiches `feature` (niveau de classe) ; facultatifs, `columns` (`key`, `label`, `kind` `value` ou `die`) et `rows` (`level`, `values`), une colonne propre à la sous-classe, fondue dans la progression de la classe quand elle est choisie et lue par une ressource en `column.<clé>` |
| `granted_spells` | `table` | sur la fiche d'une aptitude (ou d'un don) : les sorts toujours préparés, `spells` (`key`, `at_level`, `always_prepared`). Niveau de classe pour une aptitude de classe ou de sous-classe, niveau du personnage sinon |

Toute mécanique d'une aptitude de sous-classe vit sur sa fiche (`modifiers`, `choices`, `granted_spells`, `resources`, `activation`) ; la clé de ses choix reste `<sous-classe>.<aptitude>.<choix>`. Clés : celles de l'import SRD, sinon `<sous-classe>-<identifiant du nom>`. Une sous-classe écrite avant V4-57 se relit par `subclassFeaturesV1ToV2` si la table brute de l'import est là ; `scripts/convertir-sous-classes-v4-57.ts` réécrit les autres en base. La fiche minimale : `class` exige `class_progression`, `class_basics` et `subclass_slot` ; `subclass` exige `subclass_features`. Au 10 décembre, elle couvre les 12 classes et les 12 sous-classes du SRD 2024, et les 36 sous-classes personnelles.

**L'option au jet (V4-211, ADR 0190).** Ce qu'une règle propose de cocher dans l'outil de dés, au moment du jet :

| Bloc | Layout | Contenu |
|---|---|---|
| `roll_options` | `key_values` | `options`, vingt au plus : `id` (unique dans la fiche), `label` et `detail` localisés, `rolls` (`weapon_attack`, `unarmed_attack`, `after_weapon_attack`, `weapon_damage`, `unarmed_damage`, `spell_attack`, `spell_save`, `spell_effect`, `heal`, `spell_attack_missed`), `asks` : `{ kind: "gesture", gesture }` (liste fermée `ROLL_GESTURES`) ou `{ kind: "activation", activation }` (une activation de la même fiche). Conditions facultatives : `if_option` (une réponse aux choix de la fiche), `after` (un geste pris à l'attaque, aux dégâts seulement), `spell` (`min_level`, `max_level`, `schools`, `keys`), `other_creature_m` (une pastille par créature à cette distance de la cible) |

Sur une fiche `feature` (aptitude, trait, don) ou `spell` (Coup au but). Données du SRD : `data/srd/roll-options-2024.json`.

**La fiche d'espèce, de lignage et d'historique standard (V4-58, ADR 0156).** Une espèce garde `species_traits` ; un lignage est une entrée `species` qui nomme son espèce :

| Bloc | Layout | Contenu |
|---|---|---|
| `species_traits` | `key_values` | `lineage_of` (facultatif, V4-58) : l'espèce d'une fiche de lignage, dont le personnage reçoit les traits, la taille et la vitesse ; `sizes` (`label`, `range`, et `size`, la taille lue par le moteur, sinon le libellé est lu), `speed`, `creature_type`, `lifespan`, `adult_age` (facultatif, V4-41 : l'âge adulte en années ; absent, un cinquième de la longévité), `traits` (renvois vers des fiches `feature`) |
| `background` | `key_values` | la seule forme lue d'un historique : trois caractéristiques, un don, des compétences, un outil, l'équipement A et B ; ce que l'historique impose au don reste dans `choices.presets` |

La taille devient la cible `size` (rang de `TAILLES`), posée par l'espèce, ou un choix `<espèce>.size` quand il y en a deux ; la vision dans le noir, `sense.darkvision` en `min` sur les traits. Une fiche de lignage porte ses sorts dans `granted_spells`, avec la caractéristique d'incantation dans son propre `choices`. La fiche minimale ne change pas : `species` exige `species_traits`, `background` exige `background`. Au 10 décembre, elle couvre les 33 fiches d'espèce et de lignage du SRD 2024 et l'espèce personnelle, les 4 historiques du SRD et les 12 personnels.

### Système monétaire (V3.1-217, ADR 0102)

| Bloc | Layout | Contenu |
|---|---|---|
| `currency_system` | `key_values` | les pièces d'un monde, sur la fiche « Pièces de monnaie » (`standard-exchange-rates`) : `coins` (`key` — une des cinq SRD ou une clé maison en `snake_case` —, `label` fr/en, `value_cp` entier positif, `role` `common` ou `reserve`) et `break_order` (réserves seulement). Refusé : clés en double, aucune pièce courante, aucune pièce courante de valeur 1. Sans bloc : `DEFAULT_CURRENCY_SYSTEM` (le système du 13 octobre) |
| `substance` | `key_values` | une dose (V4-218) : `substance` (clé de `data/nature/substances.json`), `degree` (`none`, `mild`, `moderate`, `severe`), `dc`, `withdrawal_ability` (obligatoire en `mild`), `lot` (`trade_good`, `doses`), `poison` (SRD), `effect` (vocabulaire commun) |
| `dependence` | `table` | la table des degrés de dépendance (V4-218) : `save`, `window_days`, `dc_per_dose`, `dc_per_day`, `care_dc`, et par degré `dc`, `first_save_at`, `delay_days`, `successes`, `withdrawal` |
| `language` | `chips` | une langue du jeu de règles (V4-420) : `rare` (facultatif), `species` (la clé de l'espèce qui la parle entre soi, facultatif). Seulement sur une fiche `language` ajoutée par une variante |

### Blocs requis par type d'entrée

C'est ce qui répond à « n'oublier aucune information ». Chaque `entry_type` déclare les blocs qu'il doit posséder :

```ts
const REQUIRED_BLOCKS: Record<EntryType, BlockType[]> = {
  spell: ['spell_casting'],          // `effects` seulement quand le texte décrit une mécanique (requiredBlocks.ts)
  class: ['class_progression', 'class_basics', 'subclass_slot'],
  subclass: ['subclass_features'],   // v2 : des renvois vers des fiches `feature` (V4-57)
  weapon: ['weapon'],
  monster: ['stat_block', 'actions'],
  feature: ['feat'],                 // seulement quand le texte d'origine nomme une catégorie de don (V4-56)
  species: ['species_traits'],       // une fiche de lignage aussi : elle nomme son espèce (`lineage_of`, V4-58)
  background: ['background'],        // la seule forme lue d'un historique (V4-58)
};
```

Une entrée à laquelle il manque un bloc requis est **valide mais signalée** : bandeau sur la fiche, et liste dans une vue « règles incomplètes » du ruleset. On avertit, on n'interdit pas — mais on ne laisse rien passer en silence.

C'est la différence décisive avec le modèle monolithique : un champ absent d'un objet JSON est invisible ; un bloc absent d'une fiche se voit, et le bouton « ajouter un bloc » est juste à côté.

---

## 6. Le bloc `scaling`

La montée en puissance selon le niveau d'emplacement — le cas explicitement demandé.

```json
{
  "block_type": "scaling",
  "display": { "label": "Montée en puissance", "layout": "progression_table" },
  "data": {
    "axis": "slot_level",
    "base": 3,
    "rule": {
      "kind": "delta_per_step",
      "target": "effects.e1.damage.formula",
      "per_step": { "op": "dice", "count": 1, "faces": 6 }
    },
    "table": null
  }
}
```

Axes possibles : `slot_level` (sorts), `character_level` (sorts mineurs), `uses`, `custom`.

**Deux formes, et il faut les deux :**

- `rule` — la progression est régulière. La boule de feu gagne `1d6` par niveau : trois lignes de JSON pour dix-sept niveaux.
- `table` — la progression est irrégulière. Un sort mineur qui progresse aux niveaux 5, 11 et 17 n'a pas de règle simple ; on énumère.

Quand `table` est présente, elle prime.

**Le point de conception qui compte :** le moteur consomme `rule`, l'affichage consomme **la table engendrée par `rule`**. Une seule source, deux vues. La fiche montre donc toujours la ventilation complète — niveau 3 : 8d6, niveau 4 : 9d6, niveau 5 : 10d6… — sans que personne ait eu à la saisir, et sans risque de divergence entre ce qui est affiché et ce qui est calculé.

C'était le défaut du modèle précédent, qui plaçait la montée en puissance dans un chemin opaque (`"e1.damage.formula"`) : correct pour le moteur, inaffichable pour l'humain.

---

## 7. Le bloc `class_progression`

```json
{
  "block_type": "class_progression",
  "display": { "label": "Progression", "layout": "progression_table" },
  "data": {
    "max_level": 20,
    "columns": [
      { "key": "level",    "label": {"fr":"Niveau"}, "kind": "level" },
      { "key": "pb",       "label": {"fr":"Bonus de maîtrise"}, "kind": "formula",
        "formula": { "op":"add", "args":[ {"op":"num","v":2},
                     {"op":"floor","args":[{"op":"div","args":[
                       {"op":"sub","args":[{"op":"ref","name":"level"},{"op":"num","v":1}]},
                       {"op":"num","v":4}]}]} ] } },
      { "key": "features", "label": {"fr":"Aptitudes"}, "kind": "grants" },
      { "key": "rages",    "label": {"fr":"Rages"}, "kind": "value" },
      { "key": "rage_dmg", "label": {"fr":"Dégâts de rage"}, "kind": "value" }
    ],
    "rows": [
      { "level": 1, "features": [{"feature":"rage"},{"feature":"unarmored_defense"}],
        "rages": 2, "rage_dmg": 2 },
      { "level": 2, "features": [{"feature":"reckless_attack"},{"feature":"danger_sense"}],
        "rages": 2, "rage_dmg": 2 },
      { "level": 4, "features": [{"choice":"asi"}], "rages": 3, "rage_dmg": 2 }
    ]
  }
}
```

**Colonnes déclarées, lignes en données.** C'est la propriété qui rend le bloc à la fois modulaire et standardisé :

- Une classe maison avec une jauge de corruption ajoute une colonne. Aucun changement de schéma, aucun composant à écrire, le rendu suit.
- Les colonnes `kind: "formula"` sont calculées, jamais saisies. Le bonus de maîtrise vit dans une formule ; une variante qui change la courbe change une formule, pas vingt lignes.
- Les colonnes `kind: "grants"` sont ce que le moteur consomme pour la progression du personnage. `characterSheet()` lit `rows[level].features`, rien d'autre.
- Les colonnes `kind: "value"` sont des ressources suivies en jeu.

Une ligne omise vaut « inchangé depuis la précédente ». Trois lignes suffisent souvent là où le SRD en imprime vingt.

---

## 8. Effet sur la surcharge — c'est meilleur qu'avant

Les blocs rendent la personnalisation **plus** simple, pas moins. Une surcharge vise un bloc plutôt qu'un objet entier.

```sql
create table ruleset_overrides (
  id          uuid primary key default gen_random_uuid(),
  ruleset_id  uuid not null references rulesets(id) on delete cascade,
  entry_key   text not null,
  block_type  text,          -- null = l'action porte sur l'entrée entière
  action      text not null check (action in
                ('add_entry','disable_entry','replace_entry',
                 'add_block','patch_block','replace_block','remove_block')),
  payload     jsonb,
  patch       jsonb,         -- JSON Merge Patch (RFC 7386) si action = 'patch_block'
  note        text,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  constraint overrides_block_required check (
    (action in ('add_entry','disable_entry','replace_entry') and block_type is null)
    or (action in ('add_block','patch_block','replace_block','remove_block') and block_type is not null)
  )
);

create unique index overrides_target_uniq
  on ruleset_overrides (ruleset_id, entry_key, coalesce(block_type,''));
```

« Chez moi la boule de feu fait 6d6 » devient un `patch_block` sur `effects` : quatre lignes, et le reste de la fiche continue de suivre sa base, erratum compris.

L'algorithme de résolution de `Spec_Couche_Regles_v0_1.md` §3.3 s'applique bloc par bloc au lieu d'entrée par entrée. Même remontée de chaîne, même empilement de patchs, même profondeur maximale.

---

## 9. Effet sur les renvois

L'extraction des renvois déduits (`ruleset_entry_refs`) parcourt désormais les blocs plutôt qu'un objet unique. Le `path` d'un renvoi devient `blocks.effects.e1.save.dc` — plus précis qu'avant, ce qui permet de surligner l'endroit exact dans la fiche quand on suit un lien.

Le vocabulaire de primitives simplifie beaucoup l'extracteur : il cherche des nœuds `Reference` et des `ref` d'AST, partout, sans connaître les types de blocs. Une fonction générique de vingt lignes plutôt qu'un cas par type d'entrée.

---

## 10. SQL

```sql
create table ruleset_entry_blocks (
  id             uuid primary key default gen_random_uuid(),
  entry_id       uuid not null references ruleset_entries(id) on delete cascade,
  block_type     text not null,
  schema_version int not null default 1,
  display        jsonb not null default '{}'::jsonb,
  data           jsonb not null default '{}'::jsonb,
  display_order  numeric not null default 1000,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (entry_id, block_type, display_order)
);

create index entry_blocks_entry_idx on ruleset_entry_blocks (entry_id, display_order);
create index entry_blocks_type_idx  on ruleset_entry_blocks (block_type);

alter table ruleset_entries drop column structured_data;
```

`structured_data` disparaît. `human_readable` disparaît également : le texte devient un bloc `description`, ce qui lui apporte gratuitement la visibilité par segment — une variante maison peut donc avoir un passage visible du seul MJ.

`ruleset_entries` ne conserve que l'identité : clé, type, `ai_digest`, attribution.

---

## 11. Ce qui change dans le plan

| Document | Modification |
|---|---|
| `Spec_Couche_Regles_v0_1.md` §1.2 | `structured_data` monolithique remplacé par des blocs |
| `Spec_Couche_Regles_v0_1.md` §3 | surcharge au niveau du bloc |
| Schéma technique §9 | `ruleset_entry_blocks`, `ruleset_overrides` révisée |
| Import SRD (ticket P0-08) | le convertisseur produit des blocs, pas un objet plat |
| `src/core/schemas/rule-blocks/` | un schéma Zod par type de bloc, plus le registre |

**Coût du changement maintenant :** aucune ligne de code n'existe. Une table à écrire différemment.
**Coût dans trois mois :** réécrire l'import SRD, migrer deux mille entrées, refaire l'éditeur.

## 11 bis. Un seul vocabulaire d'effets, un seul éditeur (9 décembre 2026)

Le catalogue du §5 a grandi famille par famille, et « ce qu'une règle fait » s'y écrit de quatre façons (`effects`, `activation` et `triggers`, `actions`, `item_properties`). Les lignes directrices pour revenir à un seul vocabulaire et à un seul éditeur de fiche sont dans `specs/editeur-de-fiche.md` (V4-61, V4-55 à V4-60).

## 12. Ce qui reste ouvert

| Question | Recommandation |
|---|---|
| Un bloc peut-il apparaître deux fois dans une fiche ? | Oui pour `custom_table` et `description`, une seule fois pour les autres. À contraindre par type. |
| Les blocs de règles et les blocs de wiki partagent-ils une table ? | Non — mêmes composants, tables distinctes, pour les raisons de §1. |
| Les mises en page sont-elles paramétrables par l'utilisateur ? | Non en V1. Le bloc choisit, l'utilisateur ne fait que replier ou déplier. |
| Une bibliothèque de blocs partagés entre utilisateurs ? | Idée future, cohérente avec la marketplace du PDD §25. |

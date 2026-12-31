# Les créatures uniques : une grammaire de corps

**État** : lignes directrices du ticket V5-45 (Fable, 31 décembre 2026), codées par V5-45 ; questions à l'auteur au §12. **Voisins** : `specs/regles-sans-classes.md` §9, `specs/histoire-du-monde.md` §19, §20, §26 et §32, ADR 0221. **Sans migration, sans appel d'IA.**

Le monde porte quelques créatures que personne n'a écrites, à la manière des bêtes oubliées de Dwarf Fortress : la méthode (des pièces tirées une fois), jamais le contenu. Une créature unique est **une recette** : un plan de corps, une matière, une ou deux attaques, une faiblesse, un cran de danger. Tout son bloc sort de cette recette et des tables d'ici. L'IA la conte, et n'en décide rien (règle 8).

## 1. Ce qui est tranché

- **Elle n'a pas de base au bestiaire.** Son bloc se construit en entier (`CreatureEnBlocs`), sans passer par `assembler`. Elle ne prend ni gabarit, ni trait d'élite, ni âge.
- **Sa clé est sa recette** (§8) ; sa fiche se refait à chaque lecture (règle 16). Seules sa page et la clé écrite dessus sont gardées, comme pour une créature assemblée (V5-46).
- **Les tables vivent dans le code**, dans un seul fichier : `src/core/rules/creatureUnique.ts`. C'est un écart voulu à l'ADR 0221 (« les listes sont des données du ruleset »), pour quatre raisons. Chaque pièce est liée à une brique du moteur : en ajouter une, c'est prouver par un test qu'elle se joue. Le critère des mille graines doit porter sur les vraies tables, dans `npm run test:core`, pas sur des fiches d'essai. Une créature unique a une page qui dure : une fiche retirée du ruleset la laisserait sans bloc. Enfin le contenu est original, sans texte d'un tiers. Précédents : `VIES` et `PAR_NIVEAU` (`ageDeCreature.ts`), `PX` (`assemblerCreature.ts`). Le prix : l'auteur ne retouche un chiffre que par un commit.
- **Les phrases** (noms, signes) vivent dans `src/i18n/creatureUniqueFr.ts`. Les chiffres sont tous *(à régler)*.

## 2. Le cran de danger : tous les nombres

Le cran est un facteur de puissance (FP) de 1 à 16. `m` = `floor(FP / 4)`. Les PX sont ceux du SRD : exporter `PX` et `CRANS_DE_PUISSANCE` de `assemblerCreature.ts`, ne pas les recopier.

| FP | PX | Maîtrise | Mod. (3 + m) | CA (13 + m) | PV (15 + 15 × FP) | Attaque | DD | Attaques par round | Dégâts par round (4 + 6 × FP) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 200 | 2 | 3 | 13 | 30 | +5 | 13 | 1 | 10 |
| 2 | 450 | 2 | 3 | 13 | 45 | +5 | 13 | 1 | 16 |
| 3 | 700 | 2 | 3 | 13 | 60 | +5 | 13 | 2 | 22 |
| 4 | 1 100 | 2 | 4 | 14 | 75 | +6 | 14 | 2 | 28 |
| 5 | 1 800 | 3 | 4 | 14 | 90 | +7 | 15 | 2 | 34 |
| 6 | 2 300 | 3 | 4 | 14 | 105 | +7 | 15 | 2 | 40 |
| 7 | 2 900 | 3 | 4 | 14 | 120 | +7 | 15 | 2 | 46 |
| 8 | 3 900 | 3 | 5 | 15 | 135 | +8 | 16 | 3 | 52 |
| 9 | 5 000 | 4 | 5 | 15 | 150 | +9 | 17 | 3 | 58 |
| 10 | 5 900 | 4 | 5 | 15 | 165 | +9 | 17 | 3 | 64 |
| 11 | 7 200 | 4 | 5 | 15 | 180 | +9 | 17 | 3 | 70 |
| 12 | 8 400 | 4 | 6 | 16 | 195 | +10 | 18 | 3 | 76 |
| 13 | 10 000 | 5 | 6 | 16 | 210 | +11 | 19 | 4 | 82 |
| 14 | 11 500 | 5 | 6 | 16 | 225 | +11 | 19 | 4 | 88 |
| 15 | 13 000 | 5 | 6 | 16 | 240 | +11 | 19 | 4 | 94 |
| 16 | 15 000 | 5 | 7 | 17 | 255 | +12 | 20 | 4 | 100 |

Attaque = maîtrise + mod. ; DD = 8 + maîtrise + mod. La table s'écrit en constante dans le code ; un test la compare aux formules.

**Les bornes du lieu.** L'appelant donne un budget en PX : celui de la rencontre du lieu (`encounterBudget`, `dangerDuNiveau` de `donjons/danger.ts`), ou la somme des PX de la rencontre qu'elle remplace (comme `assemblerLaRencontre`). Le cran est **le plus haut dont les PX tiennent dans ce budget**, sans tirage. Sous 200 PX, elle ne se montre pas : le lieu garde ses occupants ordinaires et donne ses traces (§7). Au réglage `letalite: monde`, le budget est celui du lieu et ne regarde pas qui entre. Le cran est choisi à la première rencontre, puis lu dans la clé de la page.

## 3. Les plans de corps

| Clé | Nom | Taille (dé de vie) | Vitesses (m) | Membres | Attaque principale | Attaque secondaire | Carac. d'attaque | Exclut |
|---|---|---|---|---|---|---|---|---|
| `fauve` | le fauve | Grande (d10) | marche 12 | quatre pattes, une gueule | Morsure, d8 perforant, 1,5 m | Griffes, d6 tranchant, 1,5 m | Force | rien |
| `serpent` | le serpent | Très grande (d12) | marche 9, nage 9 | aucun | Morsure, d10 perforant, 3 m | Queue, d8 contondant, 3 m | Force | `bond` |
| `rapace` | le rapace | Grande (d10) | marche 9, vol 18 | deux ailes, deux serres | Serres, d8 tranchant, 1,5 m | Bec, d6 perforant, 1,5 m | Dextérité | `renverse`, `lente`, matière `pierre` |
| `colosse` | le colosse | Très grande (d12) | marche 9 | deux bras, deux jambes | Poing, d10 contondant, 3 m | Piétinement, d8 contondant, 1,5 m | Force | `bond` |
| `araignee` | l'araignée | Grande (d10) | marche 12, escalade 12 | huit pattes | Morsure, d8 perforant, 1,5 m | Pattes, d6 perforant, 3 m | Dextérité | `lente` |
| `amas` | l'amas | Grande (d10) | marche 6 | des pseudopodes | Pseudopode, d8 contondant, 3 m | Étreinte, d6 contondant, 1,5 m | Force | `bond`, matière `os` |

Caractéristiques : celle d'attaque vaut `10 + 2 × mod.` ; la Constitution `8 + 2 × mod.` ; l'autre de Force ou Dextérité 12 ; Intelligence 4, Sagesse 12, Charisme 6. Une seule sauvegarde maîtrisée : Constitution (`mod. − 1 + maîtrise`).

## 4. Les matières

La matière donne **l'élément** : le type de dégâts du souffle, du jet et de la touche.

| Clé | Dans le nom | Élément | Type de créature | CA | PV | Défenses | Fléaux possibles |
|---|---|---|---|---|---|---|---|
| `cendre` | de cendre | `fire` | Élémentaire | +0 | × 1 | immunité `fire` | `cold`, `acid` |
| `givre` | de givre | `cold` | Élémentaire | +1 | × 0,9 | immunité `cold` | `fire`, `thunder` |
| `pierre` | de pierre | `bludgeoning` | Élémentaire | +2 | × 0,9 | immunité `poison`, état Empoisonné ; marche − 3 m | `thunder`, `acid` |
| `os` | d'os | `necrotic` | Mort-vivant | +0 | × 1 | immunité `poison` et `necrotic`, état Empoisonné | `radiant`, `bludgeoning` |
| `fange` | de fange | `acid` | Aberration | − 1 | × 1,15 | immunité `acid` | `fire`, `cold` |
| `ronce` | de ronce | `poison` | Plante | +0 | × 1 | immunité `poison`, état Empoisonné | `fire`, `slashing` |

`pierre` exclut l'attaque `touche` (son élément est déjà celui de ses coups). Aucune résistance aux coups d'armes : elle doublerait la durée du combat pour qui ne lance pas de sort.

## 5. Les attaques

`part` = dégâts par round ÷ attaques par round, sans arrondi. Pour un dé à `f` faces : `nombre = max(1, round((part − mod.) / ((f + 1) / 2)))`, et l'attaque fait `nombre`d`f` + mod. Au FP 3 et plus, une action « Attaques multiples » cite par leur `id` une attaque principale puis les secondaires (deux pas). Aux FP 1 et 2, la principale seule existe.

La recette tire **deux** attaques spéciales, dans l'ordre ; la clé n'écrit la seconde qu'à partir du FP 5.

| Clé | Ce qu'elle ajoute | Brique jouée | Preuve dans le code | Exclut |
|---|---|---|---|---|
| `souffle` | Action, recharge 5-6. Cône de 4,5 m (FP 1 à 4), 9 m (5 à 10), 18 m (11 à 16). Sauvegarde de Dextérité. Échec : `round(1,5 × dégâts par round / 3,5)`d6 de l'élément ; réussite : moitié | `usage`, `targets` (zone), `saving_throw` | `npcSaveActionFromPlay`, `moitie` (`actionsDeSauvegarde.ts`) ; essai « souffle » de `assemblerCreature.test.ts` | `regard` |
| `regard` | Action. Une créature à 18 m. Sauvegarde de Sagesse. Échec : `round(part / 3,5)`d6 psychiques, et la cible tombe À terre (Effrayé n'aurait pas de fin) | `saving_throw` sans zone, `deal_damage`, `apply_condition` | `npcSaveActionFromPlay` (`failDamage` et `failCondition`) | `souffle` |
| `touche` | Sur la principale, `max(1, floor(nombre / 2))` dés deviennent autant de d6 de l'élément | un second `deal_damage` dans `on_hit` | `npcAttackFromPlay` (`npcRolls.ts`) ; essai « enflammé » | matière `pierre` |
| `renverse` | La principale, à la touche : sauvegarde de Force, ou l'état À terre | `saving_throw` dans `on_hit` | `sauvegardeALaTouche.ts` ; `soloNpcTurns.ts` (`attaque.onHit`) | plan `rapace` |
| `jet` | Une attaque à distance, 18/54 m, d6 de l'élément (même formule). Seconde variante des attaques multiples : autant de jets | `attack` avec `range` | `npcAttackFromPlay` (`ranged`), `zMultiattack.options` | rien |
| `bond` | Action bonus : elle se déplace de 9 m | `moves: { metres: 9 }` | `zCreatureMove`, `actionJouee` (`actionDeCreature.ts`) | plans `serpent`, `colosse`, `amas` |

Chaque action porte son `play` complet **et** un texte qui dit les mêmes nombres, à la façon du SRD en français (« Corps à corps : +5, allonge 1,50 m. Touché : 16 (3d8 + 3) dégâts perforants. »).

## 6. Les faiblesses, et leurs signes

| Clé | Ce qu'elle change | Condition | Poids |
|---|---|---|---|
| `vuln` + fléau | `damage_vulnerabilities: [fléau]` | le fléau est l'un des deux de la matière | 4 |
| `regen` + fléau | Trait « Régénération » : 5 PV par tour (FP 1 à 4), 10 (5 à 10), 15 (11 à 16), arrêtée un tour par le fléau. PV visés × 0,85 | le fléau est `fire`, `acid` ou `radiant`, et de la matière | 2 |
| `lente` | Dextérité 6 | plan à Force | 2 |
| `esprit` | Intelligence 1, Sagesse 6, Charisme 3 | aucune | 2 |

Preuves : les vulnérabilités suivent la créature en jeu depuis V5-46 ; la régénération est lue par `regenerationDesTraits` (`legendaires.ts`) ; les sauvegardes faibles passent par `monsterSaveBonus` et `sauvegardesDeFond`. Toute matière a un fléau qui arrête une régénération.

Le texte du trait est imposé par ce que le moteur lit : « Elle récupère 10 PV au début de son tour si elle a au moins 1 point de vie. Si la créature subit des dégâts d'acide, ce trait ne fonctionne pas à son prochain tour. » (« de feu », « radiants »).

Chaque faiblesse a un signe sur le corps (public) et une trace dans le lieu. Premier jet, que l'auteur réécrit à son goût :

| Faiblesse | Signe sur elle | Trace dans le lieu |
|---|---|---|
| `fire` | Elle se tient loin des braises. | De vieux feux entourent l'entrée ; aucun n'a été franchi. |
| `cold` | Elle ne sort pas quand il gèle. | Ses traces s'arrêtent au bord de la neige. |
| `acid` | Sa peau est creusée de sillons nets, comme rongée. | Là où le sol suinte, elle a fait un détour. |
| `thunder` | Elle se fige au moindre fracas. | Une cloche fendue pend encore à l'entrée. |
| `radiant` | Elle se détourne de ce qui est consacré. | Les signes sacrés ont été retournés contre le mur. |
| `bludgeoning` | Elle porte des fêlures là où on l'a déjà frappée. | Une masse brisée, et des éclats tout autour. |
| `slashing` | Ses tiges tranchées net n'ont pas repoussé. | Une faux rouillée est plantée dans une souche morte. |
| `lente` | Elle met longtemps à se retourner. | Ses proies ont été prises dans les passages étroits, jamais à découvert. |
| `esprit` | Elle suit le dernier bruit, quel qu'il soit. | Un leurre de chiffons a été mis en pièces, plusieurs fois. |

Avec `regen`, le signe gagne : « Ses plaies se referment à vue d'œil. »

## 7. Dans le monde

**De quels faits.** Trois, lus dans le résumé de l'histoire, sans rien y ajouter : un sortilège qui a mal tourné (`magic_disaster`, poids 3), une terre maudite encore vive (`terreMarqueeDuResume`, poids 2), la fin d'une puissance hostile (`power_end`, poids 1). Le fait est sa cause, et sa date est sa naissance. Elle ne vieillit pas et n'apprend pas.

**Combien.** `min(5, max(1, round(villes / 200)))` par monde : trois pour Anteau. Jamais deux dans la même région. Le choix se fait à graine fixe (`deriveSeed(graine du monde, "unique")`), parmi les faits rangés par identifiant. Un monde sans aucun de ces faits n'en a pas.

**Combien de temps.** Tant que sa cause tient : la terre maudite est encore marquée, ou le fait a moins de trois siècles. Ensuite elle n'est plus là ; il reste les récits.

**Où, et ce qu'elle fait.** Deux conduites, tirées à la graine (l'amas et le colosse gardent toujours) :

| Conduite | Où on la rencontre |
|---|---|
| `garde` | Au fond du lieu d'aventure né du même fait (§19, §32.4) : elle est « ce pour quoi le lieu a été scellé ». Sans lieu, elle rôde |
| `rode` | La nuit, dans la terre de son fait : elle prend, seule, la place d'une rencontre sur cinq *(à régler)*, tant qu'elle vit |

Elle ne passe jamais par `faireNaitre` : une créature unique en tête d'un tirage ne reçoit aucune pièce de plus.

**Apprendre sa faiblesse.** Quatre voies, de la moins sûre à la plus sûre :

1. **Les récits.** Près de sa terre, on en parle comme d'un lieu (§19.3) : son nom et l'endroit sont vrais ; la faiblesse dite est la vraie une fois sur trois, sinon un autre fléau de la liste, jamais un type auquel elle est immunisée. Deux personnes de la même ville disent la même chose (graine : ville et créature).
2. **Les traces du lieu** (table du §6) : toujours vraies, dites par le récit à l'entrée. Le lieu prévient (§32.4).
3. **Ce qu'on en voit** : le signe sur elle, dans le texte public de sa page.
4. **Le savoir** : au palier 5 (Arcanes, Histoire, Nature, Religion), le test réussi de V5-46 dit ses défenses, donc une vulnérabilité. Il ajoute, pour toute créature, ce que son corps cède : une régénération et ce qui l'arrête, « esquive mal », « volonté qui cède vite »

Le récit reçoit les pièces, les signes et la conduite en faits établis. La faiblesse vraie y est un secret du MJ (ADR 0117).

## 8. La clé, le nom, la page

**La clé** : `unique-<plan>-<matière>-<attaque 1>-<attaque 2 ou rien>-<faiblesse>-<fléau ou rien>-f<cran sur deux chiffres>-k<graine en base 36, six caractères>`. Exemple : `unique-fauve-givre-renverse-rien-vuln-fire-f02-k3f9a2c`. La graine ne sert qu'au nom et à la conduite : aucun nombre n'en dépend. `lireLaCleDUnique` rend `null` pour un mot inconnu ou une combinaison exclue. La clé ne contient jamais `--` : `lireLaCleDAssemblage` ne la prend pas.

**Le nom de la fiche** : plan et matière, « serpent de cendre ». **Le nom propre** : `nomPropreDeCreature` dans la langue du pays de son fait, avec la graine de la clé. La page s'intitule « Vharn, le serpent de cendre ».

**La page** naît quand on en entend parler ou qu'on la rencontre : « Ce qu'on en dit à Ostral » (un texte par ville entendue), « Ce qu'on en voit » (public), sa fiche et sa cause (réservées au MJ). « Ce qu'on en voit » tient en trois phrases : le corps (« La créature a le corps d'un serpent très grand, fait de cendre. »), ce qu'il porte (les membres du plan), le signe de sa faiblesse.

## 9. L'ordre de code, en trois lots

1. **Le noyau pur** (`creatureUnique.ts`, tests d'abord) : les tables, `cleDUnique`, `lireLaCleDUnique`, `blocDeLUnique(recette)`, `cranPourLeBudget(px)`, `recetteDeLUnique(graine)`. Aucune requête.
2. **La lecture et le monde** : la branche de `getRuleEntryForWorld` (`services/rules.ts`), avant celle des assemblages ; `uniquesDuMonde` (pur, `src/core/nature/`) : quels faits, combien, où, quelle conduite.
3. **En jeu** : la rencontre (fond du lieu, nuit), la page et ses trois phrases, les récits et les traces, la phrase du savoir, le nom propre.

**Tests.** Les deux exemples du §10, au nombre près. Mille graines × seize crans : `zStatBlockBlockData` et `zActionsBlockData` valident ; chaque action passe `actionJouee` ; chaque attaque se lit par `npcAttackFromAction`, chaque sauvegarde par `npcSaveActionFromAction`, la régénération par `regenerationDesTraits` ; le texte dit les nombres du `play` ; aucune combinaison exclue ; la clé se relit et rend le même bloc. Bornes : PX ≤ budget, et le cran du dessus n'y tient pas ; les dégâts par round de `nombresDeLaCreature` sont à 15 % ou 4 points de la table ; les PV entre 0,7 et 1,25 fois la table.

**Pièges.**
- Le DD s'écrit en nombre (`op: "num"`) : `npcSaveActionFromPlay` refuse une référence.
- « Si la créature subit… », jamais « Si elle subit… » : l'expression de `regenerationDesTraits` ne lit pas « elle ». Elle ne connaît en français que le feu, l'acide et les dégâts radiants.
- Les PV sont ceux des dés (`floor(n × (f + 1) / 2) + n × mod. de Constitution`), pas ceux de la table.
- Sans base, `ficheAssemblee` ne sert pas : la fiche (`RuleEntryDetail`, type `monster`) se construit en entier, sans attribution au SRD. Dans un jeu sans classes, elle passe par `blocSansClasse`.
- Coût (`docs/QUOTAS.md`) : la fiche ne lit rien en base ; `uniquesDuMonde` lit le résumé d'histoire déjà chargé.
- La scène retient sa page, sa clé et sa mort (`scene.uniques`) : annuler un tour les défait.
- Changer une table change les créatures déjà rencontrées, à la prochaine lecture. Ajouter une ligne ne change rien.

## 10. Deux exemples, comptés à la main

**Simple : un fauve de givre, FP 2** (`unique-fauve-givre-renverse-rien-vuln-fire-f02-k3f9a2c`). Ligne FP 2 : maîtrise 2, mod. 3, CA 13, PV 45, attaque +5, DD 13, une attaque, 16 dégâts par round, 450 PX.
- Grande, marche 12 m. Force 16, Dextérité 12, Constitution 14, Intelligence 4, Sagesse 12, Charisme 6. Sauvegarde de Constitution +4.
- CA 13 + 1 = **14**. PV visés 45 × 0,9 = 40,5 ; un d10 vaut 5,5 + 2 = 7,5 ; 40,5 ÷ 7,5 = 5,4, donc 5 dés : `floor(27,5)` + 10 = **37 (5d10 + 10)**.
- Morsure : part 16 ; (16 − 3) ÷ 4,5 = 2,9, donc 3 dés. « Corps à corps : +5, allonge 1,50 m. Touché : 16 (3d8 + 3) dégâts perforants. Sauvegarde de Force DD 13, ou À terre. » Moyenne 16,5 pour 16 visés.
- Immunité au froid, vulnérabilité au feu. Signe : « Elle se tient loin des braises. »

**Complexe : un serpent de cendre, FP 9** (`unique-serpent-cendre-souffle-touche-regen-acid-f09-k81c0de`). Ligne FP 9 : maîtrise 4, mod. 5, CA 15, PV 150, attaque +9, DD 17, trois attaques, 58 dégâts par round, 5 000 PX.
- Très grande, marche 9 m, nage 9 m. Force 20, Constitution 18, Dextérité 12. Sauvegarde de Constitution +8. CA **15**.
- PV visés 150 × 1 × 0,85 = 127,5 ; un d12 vaut 6,5 + 4 = 10,5 ; 12,1, donc 12 dés : 78 + 48 = **126 (12d12 + 48)**.
- Part 58 ÷ 3 = 19,3. Morsure : (19,3 − 5) ÷ 5,5 = 2,6, donc 3d10 ; `touche` en change un : **2d10 + 5 perforants et 1d6 de feu** (19,5). Queue : 14,3 ÷ 4,5 = 3,2, donc **3d8 + 5 contondants** (18,5).
- Attaques multiples : une Morsure, deux Queues : 19,5 + 37 = 56,5 pour 58 visés (− 3 %).
- Souffle (recharge 5-6) : 1,5 × 58 ÷ 3,5 = 24,9, donc **25d6 de feu** (87,5), cône de 9 m, Dextérité DD 17, moitié si réussite. Pour `nombresDeLaCreature` : 87,5 × 0,75 = 65,6, plus fort qu'un round de coups, donc (65,6 + 2 × 56,5) ÷ 3 = **60** (+ 3 %).
- Régénération 10, arrêtée par l'acide. Immunité au feu. Signes : sillons rongés, plaies qui se referment.

## 11. Ce que la grammaire laisse dehors

Les actions légendaires, l'empoignade, l'engloutissement, la crainte du jour et les résistances aux armes : le moteur en joue certaines, mais sur des textes du SRD que ce ticket n'a pas à imiter. Elles viendront si le jeu montre des créatures trop semblables.

## 12. Ce qui revient à l'auteur

| Question | Recommandation |
|---|---|
| Les tables dans le code, contre la lettre de l'ADR 0221 ? | Oui, pour les raisons du §1 ; ADR 0228 |
| Une régénération qui relève la créature à 0 PV, imbattable sans son fléau ? | Non pour l'instant : en solo, c'est une impasse pour qui n'a pas le bon élément |
| Combien par monde, et un réglage pour s'en passer ? | Trois pour Anteau ; pas de réglage tant que personne n'en demande |
| Dans quels jeux ? | Tous les profils : rien n'est écrit dans un ruleset (règle 18 intacte) |
| La part de vrai dans les récits | Une fois sur trois, comme les lieux (§19.3) |
| Sous 200 PX de budget, au réglage `mesuree` | Elle ne se montre pas ; le lieu donne ses traces |
| Les phrases des signes et des traces | À relire : c'est le ton du jeu, pas une règle |

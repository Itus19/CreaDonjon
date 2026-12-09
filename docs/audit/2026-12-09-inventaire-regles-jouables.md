# Inventaire des règles jouables, classe par classe (V4-30)

> Les briques de règles, leur état et les tickets de moteur sont dans [`docs/briques-de-regles.md`](../briques-de-regles.md) (V4-54).

9 décembre 2026. Lecture seule du moteur et de la base (SRD 5.2.1 en ligne), aucun code de jeu modifié. Le relevé détaillé est généré : [`docs/couverture-srd.md`](../couverture-srd.md), section « Par classe et par niveau ». Ce document en tire les conclusions, relève les phases d'un tour et les actions communes, et propose un ordre.

« Jouable » au sens de l'ADR 0100 : le moteur applique la règle seul, sans que la table ou le MJ la recalcule.

## 1. Le relevé, régénéré

Régénéré le 9 décembre (le précédent datait du 17 novembre) : 17 % de l'ensemble, 14 % des aptitudes et dons, 26 % des sorts, 0 % des objets magiques, 17 % des monstres, 13 % des états.

Ce que le relevé a gagné dans ce ticket :
- **La ventilation par classe et par niveau** (`parClasse`, `src/core/rules/coverageReport.ts`) : pour chaque classe, ses aptitudes et celles de sa sous-classe du SRD, niveau par niveau, avec le nom de chaque règle non jouable ; puis les sorts de sa liste, par niveau de sort.
- **L'amélioration de caractéristique** comptée comme jouée en code : la montée de niveau propose déjà le choix (+2, +1/+1 ou un don général) aux niveaux de la classe (`asiFeatSources`). Elle passait pour non évaluée dans les douze classes.

## 2. Par classe

Aptitudes de classe et de sous-classe du SRD, au niveau où elles s'obtiennent.

| Classe | Aptitudes jouables | Sorts de sa liste jouables | Ce qui manque surtout |
|---|---:|---:|---|
| Guerrier | 12 / 20 | — | Décalage tactique, Attaques avisées, Inflexible au-delà du 1er usage, le Champion après le niveau 7, Faveur épique |
| Roublard | 8 / 23 | — | Attaque sournoise (partielle), Visée appliquée, Frappe malicieuse, Esquive instinctive, tout le Voleur |
| Magicien | 6 / 14 | 56 / 214 | Érudition, Mémorisation de sort, tout l'Évocateur |
| Barbare | 5 / 24 | — | Rage (partielle), Témérité, Sens du danger, Instinct sauvage, Coup brutal, tout le Berserker |
| Paladin | 5 / 21 | 4 / 34 | Châtiment de paladin, Style de combat, Incantation, Aura de protection (partielle), le Serment de Dévotion |
| Barde | 4 / 16 | 22 / 116 | Inspiration bardique (partielle), Incantation, Mots cinglants, Contre-charme |
| Rôdeur | 4 / 20 | 4 / 38 | Ennemi juré, Incantation, Style de combat, tout le Chasseur |
| Moine | 3 / 24 | — | Arts martiaux, Déviation d'assaut, Frappe étourdissante, Credo du Moine (points de focalisation) |
| Ensorceleur | 3 / 14 | 44 / 130 | Sorcellerie innée, Réserve arcanique et Métamagie (partielles), la Sorcellerie draconique |
| Occultiste | 3 / 14 | 17 / 67 | Manifestations occultes, Magie de pacte, Rouerie magique, le Protecteur Fiélon |
| Clerc | 2 / 16 | 22 / 107 | Ordre divin, Incantation, Conduit divin (partiel), le Domaine de la Vie |
| Druide | 2 / 18 | 32 / 111 | Druidique, Ordre primitif, Forme sauvage, Compagnon sauvage, le Cercle de la Terre |
| **Ensemble** | **57 / 224 (25 %)** | | |

Trois lectures à garder en tête :
- **« Incantation » est non évaluée chez tous les lanceurs sauf le magicien** (V3.2-219 l'a reconnue pour lui). Les emplacements, la préparation et le lancer existent pour tous (`castSoloSpell`, `class-spellcasting.json`) ; ce qui manque est de vérifier chaque classe (sorts toujours préparés, sorts de domaine, magie de pacte) puis de la déclarer, classe par classe.
- **Les listes de sorts viennent des données 2014** (`source_raw.classes`). Celles de 2024 diffèrent (rôdeur, paladin, barde surtout) : les comptes de sorts par classe sont indicatifs jusqu'à V4-55.
- **257 fiches d'aptitude venues de la base 2014** sont restées dans le ruleset 5.2.1 parce que la fusion de l'import ne remplace que les fiches de même clé (`rage` contre `barbarian-rage`). La plupart sont des doublons ; une partie est légitime (manifestations occultes, que l'import a gardées exprès). Le relevé les compte à part ; un ticket les trie (V4-69).

## 3. Les phases d'un tour

| Phase | À la table (MJ humain) | En solo | Fichiers |
|---|---|---|---|
| Action | Gérée : comptée, signalée en dépassement (ADR 0076) | Gérée : chaque phrase est une action | `turnBudget.ts`, `turnBudgetWrite.ts`, `turnLoop.ts` (`BUDGET_COST`) |
| Attaque supplémentaire | Gérée : l'action Attaque ouvre `attacksPerAction` attaques | **Absente** : une attaque, ses dégâts, puis les PNJ jouent | `turnBudget.ts` (`spendTurnBudget`), `turnLoop.ts` (`playTurn`) |
| Action bonus | Gérée : comptée à part, options « en action bonus » (`BONUS_ACTION_OPTIONS`) | **Partielle** : une action bonus seule est un tour entier (l'attaque en plus de l'arme Légère, Second souffle) ; pas d'action et d'action bonus dans le même tour | `turnBudget.ts`, `turnIntent.ts` (attaque en plus), `featureActivation.ts` |
| Déplacement | Géré : mètres parcourus contre la vitesse, sur le plan (ADR 0077) | **Partiel** : « je recule » est un tour entier ; zones `engaged` / `near` / `far`, positions sur le plan quand il existe | `combatPositions.ts`, `spendMovement`, `soloNpcTurns.ts` |
| Réaction du personnage | Gérée : fenêtre de réaction sur un jet (ADR 0075), une par round | **Partielle** : pause du tour d'un PNJ quand il touche, pour Bouclier (V3.2-221) ; rien d'autre ne l'ouvre | `rollWindowResume.ts`, `soloRollWindow.ts`, `scene.npcEnPause` |
| Réaction d'un PNJ ou d'un monstre | **Absente** : les réactions du bloc de stats s'affichent, rien ne les déclenche | **Absente** : `jouerTourDesPnj` ne lit pas les réactions | `lib/ui/creature.ts`, `soloNpcTurns.ts` |
| Attaque d'opportunité | **Absente** | **Absente** | aucun |
| Interaction gratuite (dégainer, ouvrir une porte) | **Absente** : le champ `free` du budget n'est décompté nulle part | **Absente** (narrée sans compte) | `actionBudget.ts` |
| Concentration | Gérée : une seule à la fois, rompue par un nouveau sort ou « Rompre » ; le jet sur dégâts reste au MJ | **Gérée pour le personnage** : jet de Constitution à chaque coup reçu, rompue à 0 PV ; **absente pour les PNJ lanceurs** | `concentration.ts`, `soloNpcTurns.ts` (`concentrationCheck`) |

**Le trou principal : en solo, un tour du personnage est une seule phrase, donc un seul geste.** `playTurn` ouvre un tour neuf à chaque phrase (`startTurn`) et fait jouer les PNJ juste après. Un guerrier de niveau 5 n'attaque qu'une fois par tour, un roublard ne peut pas attaquer puis se désengager, un moine ne peut pas frapper puis faire sa Déluge de coups. Toutes les aptitudes qui reposent sur l'action bonus ou sur plusieurs attaques sont « jouables » au sens du relevé mais ne servent pas en solo. C'est le premier ticket à faire, avant toute classe (V4-64).

## 4. Les actions communes

| Action | État | Ce qui existe | Fichiers |
|---|---|---|---|
| Attaquer | Gérée | Arme, mains nues, botte de l'arme, attaque en plus (Légère) ; pas d'Attaque supplémentaire en solo (§3) | `turnIntent.ts`, `targetedRoll.ts`, `unarmedStrike.ts`, `weaponMastery.ts` |
| Magie | Gérée | Lancer un sort, emplacements, composantes, temps d'incantation compté | `soloSpells.ts`, `characterActions.ts` (`castSpell`), `spellCast.ts` |
| Foncer | Partielle | Accordée en action bonus par une règle ; pas d'action Foncer qui double le déplacement | `sheet.ts` (`BONUS_ACTION_OPTIONS`), `turnBudget.ts` |
| Esquiver | Partielle | Un PNJ « esquive » dans le récit, sans désavantage pour qui l'attaque ; le personnage ne peut pas | `npcRolls.ts`, `soloNpcTurns.ts` |
| Se désengager | Absente | Nommée seulement (sans attaque d'opportunité, elle n'a rien à empêcher) | `sheet.ts` |
| Aider | Partielle | Le familier aide le personnage (avantage au prochain jet) ; le personnage n'aide personne | `familier.ts`, `scene.aideRecue`, `turnLoop.ts` |
| Se cacher | Partielle | Table : test contre DD 15, état Caché (ADR 0078) ; solo : test opposé à un présent hors combat (V3.2-82), pas en combat | `combatHide.ts`, `turnIntent.ts` |
| Chercher | Gérée | Test de Sagesse ou d'Intelligence, DD fin, indices dissimulés | `fineDc.ts`, `searchReach.ts`, `concealedMarks.ts` |
| Étudier | Partielle | Un test d'Intelligence comme un autre ; rien de propre à l'action (connaître une créature, ses défenses) | `checkClassify.ts`, `fineDc.ts` |
| Influencer | Partielle | Test de Charisme ; l'attitude du PNJ compte (V3.2-157) ; pas la règle 2024 (attitude qui fixe le DD, refus d'un hostile) | `reputation`, `turnIntent.ts` |
| Utiliser un objet | Partielle | Manger et boire (survie), activer un objet qui porte une activation ; potions et objets magiques non jouables (0 %) | `survival.ts`, `featureActivation.ts` |
| Se tenir prêt | Absente | Nommée sur la fiche de créature seulement | `lib/ui/creature.ts` |
| Lutte (empoigner) | Absente | Annoncée dans `unarmedStrike.ts`, l'état Empoigné non joué | `unarmedStrike.ts` |
| Bousculade (pousser, jeter à terre) | Partielle | Seulement par la botte Poussée d'une arme maîtrisée | `weaponMastery.ts` |
| Combat à deux armes | Gérée | Attaque en plus de l'arme Légère, style de combat, botte Coup double en indice seulement ; en solo c'est un tour à part (§3) | `turnBudget.ts` (`lightAttack`), `turnIntent.ts` |
| Abri | Partielle | Calculé d'après le mobilier quand un plan existe (demi, trois quarts, total) ; sans plan, rien | `scenePlan.ts` (`abriDeLaCible`), `planCover.ts` |
| Repos court | Géré | Solo (« je me repose une heure »), dés de vie, recharges ; table par la fiche | `shortRest.ts`, `characterActions.ts` (`takeShortRest`) |
| Repos long | Géré | Sommeil, interruption, préparation des sorts ; table par la fiche | `sleepRest.ts`, `sleepInterrupt.ts`, `takeLongRest` |

## 5. Ce que reçoit V4-54

La liste des règles non jouables, classe par classe et niveau par niveau, est la colonne « À rendre jouable » de [`docs/couverture-srd.md`](../couverture-srd.md) (« Par classe et par niveau »). Elle se régénère avec le relevé : V4-54 y prend son échantillon, et chaque ticket de classe y lit ce qu'il reste. Les briques ne sont pas relevées ici (relecture du 9 décembre).

## 6. La conversion assistée (V3.2-270) à ce volume

Il reste de l'ordre de 170 aptitudes de classe, 250 sorts, 300 objets magiques et 260 monstres partiels. La conversion assistée aide à ce volume pour **un premier jet**, à deux conditions : un grand modèle (un service distant derrière `AiProvider`, pas le petit modèle local, qui n'est pas fait pour une sortie structurée longue) et une relecture humaine de chaque fiche avant application (`ai_proposals`, règle 9). Elle ne remplit que les briques qui existent : sur une règle qui demande une brique absente, elle ne peut que dire ce qui manque. Elle vaut donc **après** V4-61 (le vocabulaire unique) et chaque ticket de famille, pas avant.

## 7. L'ordre proposé

1. **Le tour solo en plusieurs gestes** (V4-64), puis les attaques d'opportunité et les réactions des PNJ (V4-65), puis les actions communes qui manquent (V4-66 à V4-68). Sans eux, aucune classe ne peut être « complète » en solo.
2. **Une classe complète de bout en bout, niveaux 1 à 20, sous-classe du SRD comprise.** Recommandation : **le guerrier** (12 / 20 déjà, aucun sort, et c'est lui qui profite le plus de V4-64 : Attaque supplémentaire, Fougue, Second souffle en action bonus). Puis le roublard (actions bonus, Ruse), puis le magicien (le lanceur le plus avancé, qui ouvre les sorts par niveau).
3. **Les autres classes**, des plus proches aux plus lointaines : barbare, paladin, rôdeur, moine, puis les lanceurs (clerc, barde, ensorceleur, occultiste, druide), à mesure que les sorts avancent **par niveau** (V4-55).
4. **Ensuite** les monstres (V4-60), les états et les objets magiques (V4-56, V4-59).

Les sous-classes du Manuel (V4-53, V4-62) suivent leur classe : une fois le guerrier complet, ses sous-classes du Manuel passent.

## 8. Tickets écrits

- V4-64 — Le tour du personnage en solo, en plusieurs gestes (action, action bonus, déplacement, Attaque supplémentaire).
- V4-65 — Les attaques d'opportunité et les réactions des PNJ et des monstres.
- V4-66 — Esquiver, Se désengager, Foncer et Aider, jouées par le moteur.
- V4-67 — Se tenir prêt.
- V4-68 — La lutte et la bousculade, et l'état Empoigné.
- V4-69 — Trier les fiches d'aptitude venues de la base 2014.
- V4-70 — Le guerrier complet, niveaux 1 à 20, Champion compris (choix de l'auteur, 9 décembre).

# ☐ V4-66 — Esquiver, Se désengager, Foncer et Aider, jouées par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : ces quatre actions communes n'existent qu'en partie. Un PNJ « esquive » sans effet, le personnage ne peut pas esquiver, Se désengager n'a rien à empêcher, Foncer n'existe qu'accordé en action bonus, Aider n'est que le familier qui aide le personnage. Une fois le ticket fait, chacune a son effet réel, pour le personnage comme pour les PNJ, en solo comme à la table.

**À faire.**
- **Esquiver** : jusqu'au début de son tour suivant, les attaques contre la créature ont le désavantage (si elle voit l'attaquant) et ses sauvegardes de Dextérité l'avantage ; perdu si elle est Neutralisée ou si sa Vitesse tombe à 0. Effet qui dure, posé par le moteur (`durableEffects.ts`). L'esquive des PNJ (`npcRolls.ts`) le pose aussi.
- **Se désengager** : pas d'attaque d'opportunité contre elle jusqu'à la fin du tour (V4-65).
- **Foncer** : déplacement en plus égal à la Vitesse pour ce tour (`grantTurnBudget`, `extraMovement`).
- **Aider** : le personnage aide un compagnon ou un allié (avantage à son prochain test ou à sa prochaine attaque contre un ennemi à 1,5 m de l'aidant) ; un PNJ allié peut aider le personnage. Réutiliser `scene.aideRecue`.
- **Lexique** (`src/i18n/fr.ts`) : « j'esquive », « je me désengage », « je fonce », « j'aide <nom> » reconnus sans IA (ADR 0145).
- **Action bonus** : les règles qui les accordent en action bonus (`BONUS_ACTION_OPTIONS` : Ruse du roublard, etc.) passent par le même chemin.

**Critères d'acceptation**
- [ ] Une attaque contre une créature qui esquive se fait au désavantage, jusqu'au début de son tour.
- [ ] Après « je me désengage », s'éloigner ne provoque pas d'attaque d'opportunité.
- [ ] « je fonce » double le déplacement du tour.
- [ ] Le personnage aide un compagnon, qui attaque avec l'avantage.
- [ ] Tests du noyau d'abord ; aucune de ces phrases n'appelle de modèle.

**Dépend de.** V4-64. Se fait avec V4-65.

**Ce qui a été fait** (9 décembre 2026, partie solo et moteur commun ; le ticket reste ouvert pour le geste à la table).
- Noyau : `src/core/rules/actionsCommunes.ts` (tests d'abord, `actionsCommunes.test.ts`) : lexique fermé `ACTIONS_COMMUNES_FR` (`src/i18n/fr.ts`), coût sur le compte du tour (`jouerActionCommune` : l'action, ou l'action bonus quand l'action est dépensée et que `bonusActionOptions` la permet), Se désengager pose `disengaged`, Foncer accorde la Vitesse en mouvement (`grantTurnBudget`).
- Esquiver : une marque `dodging` dans les états de la ligne de combat, comme les bottes, plutôt qu'un effet de `durableEffects.ts` (qui n'a pas de fin « au début du tour du porteur »). `advantageFromMarkers` en tire le désavantage (seulement si la cible voit l'attaquant ; perdue si Neutralisée ou Vitesse à 0), `expiredMasteryMarkers` l'éteint au début du tour du porteur (paramètre `bearer`), `conditionLabel` la lit « Esquive ». Les sauvegardes de Dextérité ont l'avantage : nouveau `saveAdvantage` des acteurs de `triggers.ts`, branché sur les attaques et les capacités à sauvegarde des PNJ.
- Solo : la route du tour reconnaît la phrase en combat avant tout classement (aucun modèle) ; `actionsCommunesSolo.ts` la joue sur le tour du personnage (V4-64) ; les attaques d'opportunité (V4-65) contre un personnage qui esquive se font au désavantage. Aider : l'allié nommé (ou le seul allié) aura l'avantage à sa première attaque du tour des PNJ ; sans allié nommé ni ennemi au contact, rien n'est payé et le fait le dit.
- PNJ (CAP §2 ter) : l'esquive des PNJ et des familiers pose la marque ; un PNJ allié sans attaque utile aide le personnage au lieu d'esquiver (`aideDuPnjAllie`).
- La marque du personnage passe aussi dans son état de jeu (le déclencheur `sync_combat_participants_from_runtime_state` recopie l'état de jeu sur la ligne) ; `endCombat` retire les esquives encore en cours.
- Table : les jets ciblés (`targetedRoll.ts`) lisent déjà la marque et le changement de tour l'éteint.
- **Reste** : un geste à la table pour jouer ces actions (esquisses à montrer à l'auteur) ; Aider pour un test de caractéristique ; l'avantage d'Aider limité à l'ennemi au contact de l'aidant ; Esquiver contre les sorts à jet d'attaque du personnage ; « Annuler ce tour » ne retire pas une esquive posée.

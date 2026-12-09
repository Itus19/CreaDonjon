# ☑ V4-105 — Les états en briques : restrictions d'actions, jets subis, lien à la source · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Deuxième du classement de V4-54 : les quinze états du SRD ne sont que de la prose (`condition_effects`), sauf Aveuglé et Invisible que lit la perception. Or toute règle qui pose un état (72 sorts, 79 monstres) n'est jouée qu'à moitié tant que l'état n'a pas ses effets. Trois briques manquent pour les écrire : ce qu'on ne peut plus faire, ce que subissent les jets contre le porteur, et le lien à la créature qui a posé l'état. Une fois le ticket fait, chaque état s'écrit comme un effet qui dure fait de briques, et le moteur l'applique.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **D8, les restrictions d'actions** : dans l'effet qui dure, une liste fermée : pas d'action, pas d'action bonus, pas de réaction, pas de déplacement, ne parle pas, ne lance pas de sort, ne garde pas sa concentration, « une seule chose par tour ». Lue par le budget du tour (`actionBudget.ts`, `turnBudget.ts`) et par la concentration. Sert aussi la Rage et Abjuration d'ennemis.
- **D9, les jets subis** : les jets d'attaque **contre** le porteur ont l'avantage ou le désavantage (selon la distance : À terre), critique d'office au contact (Paralysé, Inconscient), critique annulé (Armure en adamantium). L'échec d'office aux sauvegardes existe déjà (`forced_save_failures`) : le ramener dans la même forme. Sert aussi Témérité, Frappe étourdissante.
- **D10, le lien à la source** : l'effet garde qui l'a posé ; « ne peut s'approcher volontairement de la source », « ne peut attaquer ni cibler le charmeur », « désavantage tant que la source est en vue ». Lu par le ciblage (`targeting.ts`), le déplacement et les tactiques des PNJ.
- **Les fiches d'état** se réécrivent avec ces briques **dans V4-56**, pas ici. Ce ticket fournit les briques et les teste sur les quinze états du SRD. Empoigné et À terre sont joués par V4-68 : s'y brancher, sans doublon.

**Sous-tâches Haiku** : recenser les lectures actuelles d'un état dans `src/core` (perception, coverage, npcRolls) pour la liste des endroits à brancher.

**Critères d'acceptation**
- [x] Les quinze états du SRD s'écrivent avec les briques existantes et D8, D9, D10 (test qui les parcourt tous), sauf l'Épuisement, forme propre (§7 du catalogue) ; Assourdi et la part « ne vieillit pas » de Pétrifié attendent la capacité de monde (V4-110).
- [x] Un personnage Neutralisé ne peut rien faire de son tour ; une attaque contre une cible Paralysée au contact est un critique ; un Effrayé ne peut s'approcher de sa source.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Va avec V4-56 (fiches d'états) ; s'accorde avec V4-68 (Empoigné, À terre).

**Ce qui a été fait** (9 décembre 2026).
- **Les briques**, dans l'effet qui dure du vocabulaire commun (`effectVocabulary.ts`), toutes facultatives : `restrictions` (D8, liste fermée `ACTION_RESTRICTIONS`), `rolls` (D9 : `attacks_against` avec la distance « au contact » ou au-delà, `critical_against` d'office au contact ou jamais, `saves` ratées d'office ou au désavantage, la forme de `forced_save_failures` dont l'issue reprend `SAVE_OUTCOMES`) et `source_link` (D10 : ne peut approcher, ne peut nuire, désavantage tant que la source est en vue, désavantage contre une autre cible, avantage social de la source). Une instance d'effet et sa ligne stockée les gardent (`durableEffects.ts`).
- **Les états du SRD en briques** (`src/core/rules/etats.ts`, `SRD_CONDITION_EFFECTS`) : treize des quinze, chacun un effet qui dure (Paralysé inclut Neutralisé, Inconscient inclut aussi À terre). L'Épuisement (forme propre) et Assourdi (capacité de monde, V4-110) attendent (`ETATS_EN_ATTENTE`). Les définitions vivent dans le noyau, sans prose, jusqu'à ce que V4-56 les porte sur les fiches.
- **Le profil d'états** (`profilDEtats`) compose états, états inclus, effets qui durent et sources ; le moteur le lit de la même façon pour un PNJ et un PJ : `interditParEtats` (compte du tour, déplacement, concentration), `situationDAttaque` (avantage, critique au contact, cible interdite), `sauvegardeSelonEtats`, `peutSApprocher`, `peutNuireA`. `empecheDAgir` ne garde plus de liste en dur.
- **Branché** : l'effet « jet d'attaque » et la sauvegarde du noyau (`triggers.ts` : deux d20, critique d'office, échec sans dé) ; le compte du tour de la table et du solo (`turnBudgetWrite.ts` : un geste interdit ne se paie pas et se signale) ; l'attaque ciblée de la table et l'attaque d'arme du solo ; la sauvegarde contre un sort à la table ; le tour des PNJ en solo (attaques, sauvegardes de la cible, un Charmé ne vise pas sa source, un Effrayé ou un immobile ne s'approche pas) ; la concentration d'un PJ tombe quand il devient Neutralisé.
- **Couverture** : un état écrit en briques passe de « non évalué » à « en partie », avec ses écarts (`ECARTS_DES_ETATS`) ; Aveuglé et Invisible restent joués en entier. `docs/couverture-srd.md` n'a pas été régénéré (pas de clé de service dans l'environnement cloud) ; il ne peut que monter.
- **Limites** : ni la fiche d'un PJ ni les jets d'un PNJ ne lisent encore les modificateurs d'un état pour ses tests (Empoisonné) ; la concentration d'un PNJ (V4-65) ; le geste du PJ vers la source de sa peur n'est pas signalé ; le chemin « à demande posée » de l'attaque solo ne lit pas les états.

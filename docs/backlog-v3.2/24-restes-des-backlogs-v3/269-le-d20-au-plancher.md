# ☑ V3.2-269 — Le d20 au plancher : « un naturel au plus N compte comme N » · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** L'athlète accompli du Champion et la maîtrise du Roublard butent sur le même manque : un d20 au plancher n'est pas modélisé. Reprend V3.1-221.

**À faire.**
- Reprise de : V3.1-221 (backlog-v3.1/12-regles-jouables.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Vérifier la règle de la source SRD 5.2.1 avant de coder.
- [x] Noyau : un 7 naturel devient 10 ; un 11 n'est pas touché ; le seuil et la valeur exacte ne se cumulent pas (tests).
- [ ] Après réimport (`ingest-srd`, à lancer après la fusion), Savoir-faire passe « jouable » dans le rapport de couverture.

**Dépend de.** rien.

**Ce qui a été fait** (7 décembre 2026).
- Règle relue dans `data/srd/srd-2024.json` (SRD 5.2.1) : « Whenever you make an ability check that uses one of your skill or tool proficiencies, you can treat a d20 roll of 9 or lower as a 10. » Athlète accompli n'est plus concerné (ADR 0119 : avantage, pas plancher).
- Noyau (`src/core/schemas/rule-blocks/playable.ts`, `src/core/rules/rollWindow.ts`) : le déclencheur prend `natural_at_most` à la place de `natural` (Zod refuse les deux), et `proficient: true` (seulement un test qui emploie une maîtrise). Nouvelle opération `floor_natural` : le d20 compte au moins N, jamais plus bas. Parmi les automatiques, le plancher passe en dernier.
- Écart avec la consigne (« `set_natural` existe déjà ») : `set_natural` ferait **baisser** un dé que Chance vient de relancer (1 → 15 → 10). Le plancher est donc une opération à part, idempotente. ADR 0075 complété.
- Le jet sait s'il emploie une maîtrise : `PendingRoll.proficient`, posé par `rollSkillCheck` (fiche) et `soloRollWindow` (tour solo) d'après `usesProficiency` (`sheet.ts` ; la demi-maîtrise de Touche-à-tout n'en est pas une). Les tests de caractéristique et l'initiative n'en emploient pas ; les tests d'outil ne se lancent pas encore.
- Données : `rogue-reliable-talent` dans `data/srd/playable-2024.json`, automatique.
- Éditeur de briques : case « Cette valeur ou moins (au plus) », case « Seulement un test qui emploie une maîtrise », opération « Le d20 compte au moins ».
- Vérifié par `rollWindow.test.ts`, `sheet.test.ts`, `briquesRegle.test.ts`. Reste : le réimport en ligne puis les scripts d'auteur (`write-encounter-budget-2024.ts`, `write-commerce-2024.ts`, `write-lifestyle-expenses-2024.ts`, avec `--write`).

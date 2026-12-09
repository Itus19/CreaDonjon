# ☐ V4-74 — Le catalogue de la nature en données : schéma, fichiers, tests de couverture · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les listes de V4-72 et V4-73 sont des tableaux à lire. Le moteur a besoin de données qu'il valide. Une fois le ticket fait, le noyau lit un catalogue de plantes et d'animaux, vérifié par des tests.

**À faire.**
- Schémas Zod dans `src/core/nature/catalogue.ts` (plante, animal, habitat, abondance de base), au format de `specs/faune-et-flore.md` §3.3 ; listes fermées pour les familles, périodes, usages, rôles ; le drapeau `cultivated` et la famille de denrées des plantes cultivées.
- Les fichiers `data/nature/flore.json`, `faune.json`, `abondance.json`, transcrits des tableaux relus. Pas de migration, pas de fiche de règle (ADR 0149 §5).
- L'attribution de Wikidata (CC0) dans `NOTICE.md`.
- Tests : chaque biome a des entrées ; chaque biome × période où il pousse quelque chose a au moins une plante comestible ; chaque clé de bête existe dans le SRD ; chaque `lookalike` pointe une clé qui existe ; aucune clé en double.
- Règle 19 : le noyau n'importe aucune bibliothèque réseau ; le chargement du fichier passe par un import de données, comme le SRD.

**Sous-tâches Haiku** : transcrire les tableaux en JSON ; lancer les tests et résumer les lignes refusées.

**Critères d'acceptation**
- [ ] Les trois fichiers passent leurs schémas (test).
- [ ] Les tests de couverture passent pour les treize biomes.
- [ ] `npm run typecheck && npm run lint && npm run test:core` passent.

**Dépend de.** V4-72, V4-73.

**Ce qui a été fait** (à remplir à la clôture).

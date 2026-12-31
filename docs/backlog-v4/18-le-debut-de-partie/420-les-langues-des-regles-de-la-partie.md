# ☐ V4-420 — Les langues « comme dans les règles » sont celles du ruleset de la partie · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le cran `rules` lit `data/srd/langues-2024.json` dans le code. Une fois le ticket fait, il lit les langues du ruleset de la partie, et retombe sur le fichier seulement quand le ruleset n'en a pas.

**À faire.**
- Lire d'abord l'ADR 0216 et `specs/societes.md` §1.10 ter.
- `languesDesRegles.ts` reçoit la liste au lieu de l'importer ; le service `langues.ts` la charge avec le ruleset résolu (cache par ruleset, comme les états de V4-124).
- Le cran par défaut à la création suit le profil (V4-417) ; d'ici là, rien ne change au défaut.

**Sous-tâches Haiku** : recenser les lecteurs de `SRD_LANGUAGES`.

**Critères d'acceptation**
- [ ] Une langue ajoutée au ruleset personnel est offerte à la création du personnage et comprise en conversation (tests).
- [ ] Un ruleset sans langue donne les dix-neuf du SRD, comme aujourd'hui (test).

**Dépend de.** rien (le défaut par profil attend V4-417).

**Ce qui a été fait** (à remplir à la clôture).

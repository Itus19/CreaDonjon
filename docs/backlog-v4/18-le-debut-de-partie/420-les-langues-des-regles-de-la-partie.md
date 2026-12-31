# ☑ V4-420 — Les langues « comme dans les règles » sont celles du ruleset de la partie · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le cran `rules` lit `data/srd/langues-2024.json` dans le code. Une fois le ticket fait, il lit les langues du ruleset de la partie, et retombe sur le fichier seulement quand le ruleset n'en a pas.

**À faire.**
- Lire d'abord l'ADR 0216 et `specs/societes.md` §1.10 ter.
- `languesDesRegles.ts` reçoit la liste au lieu de l'importer ; le service `langues.ts` la charge avec le ruleset résolu (cache par ruleset, comme les états de V4-124).
- Le cran par défaut à la création suit le profil (V4-417) ; d'ici là, rien ne change au défaut.

**Sous-tâches Haiku** : recenser les lecteurs de `SRD_LANGUAGES`.

**Critères d'acceptation**
- [x] Une langue ajoutée au ruleset personnel est offerte à la création du personnage et comprise en conversation (tests).
- [x] Un ruleset sans langue donne les dix-neuf du SRD, comme aujourd'hui (test).

**Dépend de.** rien (le défaut par profil attend V4-417).

**Ce qui a été fait** (31 décembre 2026).
- Une langue devient un type de fiche de règles (`language`), ajoutée par une variante : son nom, courante ou rare, et l'espèce qui la parle. « Créer une langue » se trouve avec les autres créations de règles. Aucune migration : une fiche ajoutée vit dans une surcharge.
- `languesDuJeu` (noyau) rend les dix-neuf du SRD et celles ajoutées ; un ruleset qui n'hérite pas du SRD n'a que les siennes et le commun ; sans aucune fiche de langue, les dix-neuf du SRD. Le service `languesDuRuleset.ts` les lit et les garde cinq minutes, avec la mémoire de V4-124 (`memoireDesRegles.ts`).
- Elle est offerte à la création du personnage et sur sa fiche, comprise en conversation, et reconnue sur la ligne « Langues » d'une créature.
- Dans un monde né avec ces règles, l'espèce la parle entre soi : ses villes, ses gens et ses livres anciens la portent. Elle est copiée avec l'espèce à la création, comme la longévité (V4-419).
- **Limite** : une langue ajoutée après la naissance du monde se choisit et se comprend, mais n'entre pas dans les villes déjà nées.
- Le défaut à la création ne change pas ici : V4-417.

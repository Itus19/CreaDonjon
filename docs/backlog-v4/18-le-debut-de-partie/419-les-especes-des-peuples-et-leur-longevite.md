# ☐ V4-419 — Les espèces du monde viennent des règles de la partie : présence et longévité se règlent · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** `especesDeLaBase` lit toujours la base officielle ; le choix n'existe que pour une carte importée ; la longévité ne se règle pas. Une fois le ticket fait, les peuples prennent leurs espèces dans le ruleset choisi, pour une carte générée aussi, et chaque espèce a une longévité réglable au départ (demande de l'auteur : jusqu'à des elfes « sans âge »).

**À faire.**
- `/api/rulesets/especes` prend le ruleset (Zod) ; `longevites.ts` le lit à la place de `BASE_DES_CARTES`.
- Demande de l'auteur (31 décembre) : l'écran liste **toutes les espèces du ruleset**, chacune avec sa présence dans ce monde (absente, rare, au hasard, courante, dominante) et sa longévité (modifiable entre les bornes de `zEspeceDePeuple`, avec un cran « sans âge », quand le domaine `longevite` est confié au monde). On ne choisit plus une espèce par peuple.
- Noyau, tests d'abord : `tirerLesEspeces` (`src/core/worldgen/azgaar/peuples.ts`) reçoit ces parts et donne une espèce à chaque peuple de la carte, à graine fixe ; « au hasard » partout redonne le tirage d'aujourd'hui. Une espèce absente n'est jamais tirée ; toutes absentes est refusé.
- `PeuplesDeLaCarte` (le choix peuple par peuple) ne reste, replié, que pour une carte importée.
- La valeur réglée est gardée sur le peuple du monde (`cultures.species`) ; la fiche de l'espèce n'est jamais touchée (règle 18). Fixée à la création.
- Vérifier au banc (V4-262) qu'une espèce à 10 000 ans ne casse pas l'histoire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Avec le ruleset de l'auteur, l'aasimar est listé (test sur la lecture).
- [ ] Une espèce « absente » ne peuple aucun peuple ; « dominante » en peuple plus que « rare » sur cent graines (tests du noyau).
- [ ] Une longévité changée se retrouve dans `especesDuMonde` et change les règnes (test du noyau).
- [ ] Sans rien toucher, l'histoire d'une carte est identique à celle d'avant (test).

**Dépend de.** V4-418.

**Ce qui a été fait** (à remplir à la clôture).

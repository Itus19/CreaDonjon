# ☐ V4-419 — Les espèces des peuples viennent des règles de la partie, et leur longévité se règle · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** `especesDeLaBase` lit toujours la base officielle ; le choix n'existe que pour une carte importée ; la longévité ne se règle pas. Une fois le ticket fait, les peuples prennent leurs espèces dans le ruleset choisi, pour une carte générée aussi, et chaque espèce a une longévité réglable au départ (demande de l'auteur : jusqu'à des elfes « sans âge »).

**À faire.**
- `/api/rulesets/especes` prend le ruleset (Zod) ; `longevites.ts` le lit à la place de `BASE_DES_CARTES`.
- `PeuplesDeLaCarte` sert aussi au monde neuf ; à côté de chaque espèce, sa longévité, modifiable entre les bornes de `zEspeceDePeuple`, avec un cran « sans âge » (valeur dans la spec).
- La valeur réglée est gardée sur le peuple du monde (`cultures.species`) ; la fiche de l'espèce n'est jamais touchée (règle 18). Fixée à la création.
- Vérifier au banc (V4-262) qu'une espèce à 10 000 ans ne casse pas l'histoire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Avec le ruleset de l'auteur, l'aasimar est proposé (test sur la lecture).
- [ ] Une longévité changée se retrouve dans `especesDuMonde` et change les règnes (test du noyau).
- [ ] Sans rien toucher, l'histoire d'une carte est identique à celle d'avant (test).

**Dépend de.** V4-418.

**Ce qui a été fait** (à remplir à la clôture).

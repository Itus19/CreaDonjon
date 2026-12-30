# ☐ V4-306 — Le plan du récit : ordonner les faits, fondre, lier, taire le banal · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §4 · ADR 0198.

**Objectif.** Les faits d'un tour tombent en liste, dans l'ordre où le code les a produits. Une fois le ticket fait, la plume les range comme le ferait une personne qui raconte : le décor, le geste, son issue, la réaction ; deux faits du même acteur fondus en une phrase ; un lien entre les phrases (« tandis que », « à peine… que », « mais ») ; le banal omis ou résumé.

**À faire.**
- `src/core/plume/plan.ts`, pur, tests d'abord : un poids d'importance par sorte de fait (un mort pèse plus qu'un pas), un ordre de lecture, des règles de fusion (même acteur, cause et effet, simultané) et de liaison tirées du lien réel entre les faits (cause, opposition, suite), jamais au hasard.
- Le premier nom dit est un nom, les suivants un pronom ou une reprise (« l'aubergiste », « la vieille ») tirée de ce que le personnage sait de la personne (rien de caché, règle 5).
- Une longueur visée par situation (V4-308 la règle) : ce qui dépasse est résumé (« trois autres coups ne portent pas »), les chiffres restent sous le texte.
- Le plan ne supprime aucun fait du journal : il choisit ce qui se raconte, le détail reste dépliable.

- **Le rythme** (audit, §4.1) : deux phrases de suite n'ont pas la même attaque (pas deux fois un nom en tête, pas deux fois « Pendant ce temps »), et une phrase longue est suivie d'une courte.

**Sous-tâches Haiku** : rejouer vingt tours dorés et compter les phrases avant et après.

**Critères d'acceptation**
- [ ] Deux gestes du même présent sortent en une phrase liée (test).
- [ ] Un lien de cause n'est écrit que si le moteur porte cette cause (test).
- [ ] Aucune reprise ne révèle un métier, un nom ou un trait que le personnage ignore (test, règle 5).
- [ ] Un tour de dix faits tient dans la longueur visée, et le journal garde les dix.

- [ ] Sur mille tours du banc, jamais deux phrases de suite avec la même attaque tant qu'une autre tournure convient (test).

**Dépend de.** V4-303, V4-304, V4-305.

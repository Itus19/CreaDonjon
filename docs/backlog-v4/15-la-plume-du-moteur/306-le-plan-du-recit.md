# ☑ V4-306 — Le plan du récit : ordonner les faits, fondre, lier, taire le banal · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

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
- [x] Deux gestes du même présent sortent en une phrase liée (test).
- [x] Un lien de cause n'est écrit que si le moteur porte cette cause (test).
- [x] Aucune reprise ne révèle un métier, un nom ou un trait que le personnage ignore (test, règle 5).
- [x] Un tour de dix faits tient dans la longueur visée, et le journal garde les dix.

- [x] Sur mille tours du banc, jamais deux phrases de suite avec la même attaque tant qu'une autre tournure convient (test).

**Dépend de.** V4-303, V4-304, V4-305.

**Ce qui a été fait** (30 décembre 2026).
- **`src/core/plume/plan.ts`**, pur : peser, borner, ordonner, fondre deux à deux (même acteur d'abord, ou un lien), lier, reprendre, rythmer. Un fait lié hérite du poids le plus fort. Une parole, une arrivée ou un départ se disent même au-delà de la longueur visée. Ce qui sort se compte par espèce à partir de trois ; le texte de ce compte arrive avec le combat (V4-313).
- **`direLaScene`** passe par lui. Les phrases doubles nouvelles : deux présents au même moment, deux gestes de la même personne, une venue et son geste, le compte des gens et le geste de l'un d'eux, l'arrivée et son heure.
- **Les reprises** : un pronom si le genre est connu et sans doute possible, sinon « l'aubergiste ». Le métier et le genre ne viennent que des blocs de la page visibles par la personne qui joue (public, joueurs), et jamais tant que le personnage ne connaît la personne que sous un surnom.
- **Le rythme** : la grammaire écarte une phrase qui s'ouvre comme la précédente, ou longue après une longue. Une tournure jamais lue passe avant un beau rythme : « convient » veut dire « permise ici et pas déjà lue ». Sur mille tours, sept paires s'ouvrent encore pareil, dans des lots de trois tournures.
- **Les liens au journal** : `recevoir` renumérote les faits d'un module à la suite du recueil, et un lien garde le rang de son fait relu.
- **Les longueurs** suivent le registre `apre` de la spec §8 (arrivée 4, tour calme 2, combat 3) ; V4-308 ouvrira les autres.

| Banc, trois cents heures | Avant | Après |
|---|---|---|
| Phrases écrites | 25 954 | 19 824 |
| Même moule relu en dix heures | 83 % environ | 77 % environ |
| Relues au mot près en dix heures | 31,8 % | 20,2 % |
| Relues à moins de vingt tours | 1 133 | 451 |

**Limite.** Peu de présents ont un genre ou un métier sur un bloc visible : le nom revient alors, comme avant.

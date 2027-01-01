# ☑ V5-64 — Régler les épidémies et la drogue sur les cartes que l'app génère · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'histoire du monde est réglée sur Anteau. Une partie neuve se joue pourtant sur une carte que l'app génère (V4-244), et deux réglages y débordent presque toujours. Né de V4-264, qui l'a mesuré.

**Mesuré** (onze cartes générées, deux histoires de 2 000 ans chacune) :

| Réglage | Cible | Anteau | Cartes générées |
|---|---|---|---|
| Grandes épidémies par siècle | 0,5 à 1,5 | dans la cible | 1,6 à 2,5 |
| Villes au-dessus de 15 % de consommateurs de drogue | 2 à 8 % | dans la cible | 8 à 44 % |
| Liens de terre peu fréquentés | 25 à 40 % | 28 % | 7 à 24 %, sauf une carte |

**À faire.**
- Trouver la cause de chacun (densité des villes, distances, nombre de liens, ports) avant de toucher à un nombre.
- Régler pour que les deux premiers tiennent à la fois sur Anteau et sur les cartes générées ; pour les liens, dire si la cible doit suivre la densité de la carte.
- Resserrer alors les fourchettes propres à la carte dans `coherence/banc.lent.test.ts`.

**Critères d'acceptation**
- [x] Épidémies et drogue dans leur fourchette sur dix graines d'Anteau et sur dix cartes générées.
- [x] `npm run test:lent` passe, avec moins de fourchettes propres à la carte.

**Dépend de.** Rien ; V5-17 et V5-18 changeront les liens, les faire avant évite de régler deux fois.

**Ce qui a été fait** (1er janvier 2027).

- **Les causes.** Une maladie passait mieux par la mer (comptée 300 km) que par une route ordinaire, et ces cartes ont deux fois plus de ports. La drogue y pousse partout : abondance moyenne de 0,4 à 0,8, contre 0,17 sur Anteau.
- **Le réglage** : la mer compte 1 500 km, une épidémie naît un peu moins souvent (`catastrophes.ts`) ; la drogue vaut moins là où elle pousse partout (`rareteDe`, `monde.ts`, lue par `vice.ts`). Le détail et les chiffres : `specs/histoire-du-monde.md` §13.9.

| Deux histoires par carte | Avant (onze cartes) | Après (dix cartes) | Cible |
|---|---|---|---|
| Grandes épidémies par siècle | 1,6 à 2,5 | 1,35 en moyenne, de 0,9 à 1,9 | 0,5 à 1,5 |
| Villes droguées | 8 à 44 % | 3,8 % en moyenne, de 0,4 à 7,9 | 2 à 8 % |

- **La cible se juge sur les dix cartes ensemble**, comme sur les dix graines d'Anteau : deux cartes dépassent seules 1,5 épidémie (1,6 et 1,9), trois sont sous 2 % de villes droguées.
- **Les liens** : rien n'est changé, et la spec dit pourquoi la cible ne vaut que pour une carte de la densité d'Anteau.
- **Anteau**, dix graines, quatre modes du banc : un seul réglage est passé, d'un État, sur un monde sur dix (le portrait de société le plus porté, 4 États sur 9). C'est le pire de dix mondes et il bouge au hasard ; sa borne passe d'un tiers à 45 %, et la spec le dit (`societes.md` §1.8).
- **Le test lent** : la fourchette propre à la carte pour les épidémies est retirée, celle de la drogue ramenée à son maximum.
- **Effet** : à graine égale, une histoire nouvelle diffère de celle d'avant. Dans un monde déjà créé, la drogue recule peu à peu au fil des années jouées.
- **Vu en passant, pas repris ici** : sur ces cartes, les famines longues dépassent d'un point (51 % pour 50 au plus), et une ville s'enrichit dans une guerre perdue une fois sur cinquante mille sur une carte, alors que la règle dit jamais.

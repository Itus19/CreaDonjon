# ☐ V5-64 — Régler les épidémies et la drogue sur les cartes que l'app génère · `S` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Épidémies et drogue dans leur fourchette sur dix graines d'Anteau et sur dix cartes générées.
- [ ] `npm run test:lent` passe, avec moins de fourchettes propres à la carte.

**Dépend de.** Rien ; V5-17 et V5-18 changeront les liens, les faire avant évite de régler deux fois.

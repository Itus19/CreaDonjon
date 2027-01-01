# ☐ V4-264 — Mesurer sur la Surface, récrire les budgets, et faire tenir les fourchettes par un test · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les budgets de temps sont dépassés de 2 à 16 fois sans que personne ne s'arrête, et `master` porte 15 écarts au banc (`docs/audit/2026-12-30-moteur-de-simulation.md` §3, §4.5). Une cible qu'on dépasse sans conséquence n'en est plus une. Une fois le ticket fait, les cibles viennent d'une mesure sur la machine de l'auteur, et un écart de réglage fait échouer un test.

**À faire.**
- Avec l'auteur (dix minutes) : sur la Surface, `npm run apercu:budget -- anteau.json 1 2000 1`, et le script de mesure de l'audit (histoire entière, une année de jeu, une saison, tailles). Ce geste ferme aussi V4-233.
- Récrire `specs/histoire-du-monde.md` §9 et §12.9 d'après la mesure : un budget par couche égal à la mesure plus un quart, un total, et les tailles (résumé, instantané) à la place des 150 ko et 70 ko d'origine.
- Corriger les trois fourchettes de réglage en écart sur dix graines d'Anteau (`liens_peu_frequente`, `bandes_vivantes`, `bandes_chez_les_vaincus`), ou relever la fourchette en disant pourquoi.
- Un test (`banc.test.ts`, marqué lent, hors `test:core`) qui joue les fourchettes de réglage sur une carte de taille moyenne suivie par Git : une carte générée par l'outil embarqué (V4-244), réduite au monde abstrait. Anteau reste hors du dépôt. Les temps ne sont pas dans le test (ils dépendent de la machine).
- La consigne du dossier (`.claude/rules/`) dit de lancer ce test avant de fusionner un changement de couche.

**Critères d'acceptation**
- [ ] Le tableau des mesures de la Surface est dans le ticket et dans la spec.
- [x] `npm run apercu:budget` ne signale plus d'écart de réglage sur dix graines d'Anteau.
- [x] Le test lent échoue si l'on dérègle une constante (vérifié une fois à la main).

**Dépend de.** L'auteur, pour la mesure.

**Reste ouvert** : la mesure sur la Surface (première case), et les budgets de temps de `specs/histoire-du-monde.md` §9 et §12.9 qui en viennent. Le geste est celui du premier point « À faire ».

**Ce qui a été fait** (1er janvier 2027, tout ce qui ne demande pas la Surface).

- **Les trois écarts, corrigés sans toucher à une fourchette** (dix graines d'Anteau, 2 000 ans, réglage simple) :

| Réglage | Avant | Après | Fourchette |
|---|---|---|---|
| Liens de terre peu fréquentés | 19,4 % | 28 % | 25 à 40 % |
| Bandes vivantes pour cent villes | 9,1 | 4,6 | 2,5 à 6,7 |
| Naissances chez les vaincus, contre le taux ordinaire | 1,4 fois | 3,3 fois | 2 au moins |

- **La cause des bandes** : elles ne se faisaient chasser que par un État dont la garde dépasse 0,6, et sur Anteau plus aucun n'y arrive au présent. Les soixante-quatre places restaient pleines de bandes vieilles de deux à neuf siècles. La chance d'être battue suit désormais la garde, sans seuil ; une paix sans défaite fait naître moins de bandes qu'une défaite ; une bande fonde un État dès cent personnes (`sim/bandes.ts`, spec §13.4).
- **La route** : le cran « peu fréquenté » va jusqu'à 1 000 au lieu de 800 (`sim/crans.ts`). Le chemin d'un bourg de 3 000 âmes à un village de 500, à 40 km, passe donc d'ordinaire à peu fréquenté : le repère de la spec §13.2 et son test le disent.
- **Effet** : les histoires nouvelles diffèrent de celles d'avant à graine égale. Un monde déjà créé garde la sienne ; ses bandes suivront les nouvelles règles dans les années jouées.
- **Le test lent** : `coherence/banc.lent.test.ts`, 55 tests, 38 s, trois histoires de 2 000 ans sur une carte de 644 villes et 12 États (`carteDuBanc.json`, 614 ko, refaite par `scripts/azgaar/carteDuBanc.ts`). Il a son projet Vitest : `npm run test:lent` et `npm run test` le jouent, `test:core` et `test:unit` non. Il laisse un dixième de jeu au bord d'une fourchette, et quatre fourchettes propres à cette carte sont écrites dans le test.
- **Vérifié à la main** : avec les bandes d'avant, il échoue sur deux réglages ; avec un seuil de trafic doublé, sur deux autres. **Sa limite** : la lassitude des guerres doublée ne le fait pas échouer ; il voit une dérive qui sort d'une fourchette, pas tout changement.
- **Trouvé en chemin** : les fourchettes sont réglées sur Anteau, et les cartes que l'app génère ne leur ressemblent pas toutes. Sur onze d'entre elles, les grandes épidémies reviennent de 1,6 à 2,5 fois par siècle (cible 0,5 à 1,5) et 8 à 44 % des villes sont droguées (cible 2 à 8 %) : V5-64.
- **Pas fait** : les temps par couche n'ont pas été relus ici, ils attendent la même mesure.

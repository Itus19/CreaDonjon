# ☑ V4-289 — Une route coupée vide l'étal : bandes et embargo comptent au présent comme dans l'histoire · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : le blé est en vente ou non selon que sa ligne d'approvisionnement tient, coupée par des bandits, une guerre ou des relations qui se dégradent. Contrôle fait dans le code : la guerre, le siège, un port abîmé et l'embargo ferment déjà une route pour l'abondance au présent (`src/core/economie/abondance.ts`, `ouvertureDuLien`). Deux trous : une **bande qui pille une route** réduit le trafic (V4-214, V4-216) mais pas l'arrivée des denrées sur l'étal ; et l'**embargo** n'est jamais passé à l'histoire simulée (`sim/economie.ts` : « attend les relations de V3.2-191 », resté à `false`). Une fois le ticket fait, les mêmes causes coupent une route partout.

**À faire.**
- `abondance.ts` lit la pression des bandes sur un lien (`ouvertureSousPression`, `sim/territoires.ts`) comme une ouverture réduite, par la mesure partagée de `sim/mesures.ts` : une seule source (ADR 0182).
- `sim/economie.ts` passe l'embargo réel (relation sous −0,5) à `ouvertureDuLien`. Cela change les histoires : mesurer l'écart au banc de cohérence sur dix graines d'Anteau et le dire.
- La raison d'un manque (`prix.ts` la rend déjà) nomme la cause : « la route de … est tenue par … », « … a fermé ses portes à … ».
- Tests d'abord, dans le noyau. Aucune couche nouvelle : on branche deux couches qui existent (V4-261).

**Critères d'acceptation**
- [x] À graine fixe, une ville qui ne reçoit son grain que par une route tenue par une bande qui pille perd un cran d'abondance au moins, et le retrouve quand la bande est défaite (test).
- [x] Deux États sous embargo ne commercent plus dans l'histoire simulée (test) ; les fourchettes du banc tiennent, ou l'écart est écrit.
- [x] La raison du manque dite en jeu nomme la bande ou l'embargo.

**Dépend de.** Rien. Peut se faire avant le banc V4-262 pour la partie « présent » ; la partie « histoire » le dit au banc de cohérence.

**Ce qui a été fait** (30 décembre 2026)

- **Une bande coûte un cran** sur chaque lien qu'elle tient, comme un port abîmé, plus la part que l'histoire lui voit prendre (`resteDeLaBande`, `sim/mesures.ts`, la même mesure que `traficDuLien`). La part seule ne suffisait pas : mesurée sur Anteau, elle vaut de 5 à 10 % pour presque toutes les bandes, et aucun étal n'aurait bougé.
- **Le résumé de l'histoire** garde deux listes facultatives, `present.tolls` (la part de chaque bande) et `present.embargoes` (les États fermés l'un à l'autre hors des guerres). Un monde créé avant garde ses prix jusqu'à sa prochaine année. Aucune migration.
- **L'embargo vaut dans l'histoire** : `sousEmbargo` (relation sous −0,5) passe au commerce annuel et au trafic. Les relations retombent vite après une paix : il ne dure guère plus d'un an, et souvent aucun n'est en cours au présent.
- **Le marché nomme la cause** : la première coupure sur le chemin de la denrée, trouvée en refaisant le calcul sans les bandes, puis sans les embargos, et seulement quand un prix cher le demande.
- **Une bande dispersée par le personnage** rouvre la route aussitôt, sans attendre que l'année tourne (`apresLesFaits`).
- **Sur Anteau au présent** (graine de la carte, 64 bandes) : 61 prix sur 11 500 nomment une bande.

**Écart au banc de cohérence** (dix graines d'Anteau, 2 000 ans, avant → après). Aucune mesure du monde ne change de côté : les trois écarts de réglage d'avant restent les seuls.

| Mesure | Avant | Après | Fourchette |
|---|---|---|---|
| Part du temps en guerre | 25,5 % | 25,2 % | 15 à 30 % |
| Durée des guerres (ans) | 3,84 | 3,80 | 2 à 6 |
| Famines par ville et par siècle | 0,89 | 0,87 | 0,5 à 2 |
| Villes changées de maître | 76,2 % | 74,3 % | 60 à 90 % |
| Pire chute en un siècle | 11,0 % | 6,6 % | 35 % au plus |
| États qui admettent la servitude | 49,6 % | 44,8 % | 20 à 60 % |
| Routes peu fréquentées (écart connu) | 19,3 % | 19,8 % | 25 à 40 % |
| Bandes vivantes (écart connu) | 9,33 | 9,31 | 2,5 à 6,7 |
| Bandes chez les vaincus (écart connu) | 1,41 | 1,36 | 2 au moins |

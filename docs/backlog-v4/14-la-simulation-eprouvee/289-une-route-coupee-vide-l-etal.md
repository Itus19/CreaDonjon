# ☐ V4-289 — Une route coupée vide l'étal : bandes et embargo comptent au présent comme dans l'histoire · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : le blé est en vente ou non selon que sa ligne d'approvisionnement tient, coupée par des bandits, une guerre ou des relations qui se dégradent. Contrôle fait dans le code : la guerre, le siège, un port abîmé et l'embargo ferment déjà une route pour l'abondance au présent (`src/core/economie/abondance.ts`, `ouvertureDuLien`). Deux trous : une **bande qui pille une route** réduit le trafic (V4-214, V4-216) mais pas l'arrivée des denrées sur l'étal ; et l'**embargo** n'est jamais passé à l'histoire simulée (`sim/economie.ts` : « attend les relations de V3.2-191 », resté à `false`). Une fois le ticket fait, les mêmes causes coupent une route partout.

**À faire.**
- `abondance.ts` lit la pression des bandes sur un lien (`ouvertureSousPression`, `sim/territoires.ts`) comme une ouverture réduite, par la mesure partagée de `sim/mesures.ts` : une seule source (ADR 0182).
- `sim/economie.ts` passe l'embargo réel (relation sous −0,5) à `ouvertureDuLien`. Cela change les histoires : mesurer l'écart au banc de cohérence sur dix graines d'Anteau et le dire.
- La raison d'un manque (`prix.ts` la rend déjà) nomme la cause : « la route de … est tenue par … », « … a fermé ses portes à … ».
- Tests d'abord, dans le noyau. Aucune couche nouvelle : on branche deux couches qui existent (V4-261).

**Critères d'acceptation**
- [ ] À graine fixe, une ville qui ne reçoit son grain que par une route tenue par une bande qui pille perd un cran d'abondance au moins, et le retrouve quand la bande est défaite (test).
- [ ] Deux États sous embargo ne commercent plus dans l'histoire simulée (test) ; les fourchettes du banc tiennent, ou l'écart est écrit.
- [ ] La raison du manque dite en jeu nomme la bande ou l'embargo.

**Dépend de.** Rien. Peut se faire avant le banc V4-262 pour la partie « présent » ; la partie « histoire » le dit au banc de cohérence.

**Ce qui a été fait** (à remplir à la clôture).

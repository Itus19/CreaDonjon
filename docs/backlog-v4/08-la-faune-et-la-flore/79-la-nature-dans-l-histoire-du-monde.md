# ☑ V4-79 — La nature dans l'histoire du monde : gibier, prédateurs, hivers des loups · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire du monde a un climat, des récoltes et des famines, mais la nature sauvage n'y joue aucun rôle. Une fois le ticket fait, une couche « nature » fait monter et descendre le gibier et les prédateurs de chaque pays au fil des siècles, pour des causes lisibles, et la partie commence avec des contrées qui en portent la trace.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` (réglages, événements, causes), dans les règles communes du §12.
- Une couche annuelle dans `src/core/worldgen/history/sim/`, deux indices par ville (gibier, prédateurs), qui **réagit** aux autres couches (§12.6, pas de dé nu) : année froide ou sèche, famine (on chasse plus), guerre et épidémie (les campagnes se vident, le gibier revient), population.
- Des événements avec leur cause : gibier décimé, hiver des loups aux portes d'un village, forêt mise en défens par un État (une des réponses de V4-36 ; le braconnage rejoint V4-47).
- Au présent, les indices deviennent la pression de départ des contrées (V4-75) ; le rattrapage à l'arrivée dans une ville (V3.2-201) les met à jour.
- Le milieu qui s'abîme (forêt reculée, terre épuisée) reste à V4-40 : ne pas le refaire ici.
- Mesurer le temps avant et après (§12.9).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une famine est suivie d'une baisse du gibier dans le journal de la même ville (test).
- [x] Un hiver des loups a toujours une cause écrite : gibier bas et prédateurs hauts (test).
- [x] Sur Anteau à 2 000 ans, le temps ajouté tient dans le budget du §12.9, chiffres notés.
- [x] Le présent de la carte est toujours tenu (test de convergence existant).

**Dépend de.** V4-75. V4-36 pour la mise en défens.

**Ce qui a été fait.**

27 décembre 2026. Aucune migration. Les règles sont dans `specs/faune-et-flore.md` §6 (écrites par ce fil d'après les choix du 9 décembre, à relire par Fable) : `specs/histoire-du-monde.md` y renvoie.

- **La couche** (`src/core/worldgen/history/sim/nature.ts`) : gibier et prédateurs par ville, sans aucun dé. Elle réagit aux récoltes, aux famines, aux guerres, aux épidémies et à la population. Elle ne leur rend rien : le reste de l'histoire est identique avec ou sans elle (test), donc le présent de la carte est tenu.
- **Deux événements** : le gibier décimé et l'hiver des loups, avec leur cause. L'hiver des loups entre dans la frise du monde ; le gibier décimé n'y reste guère que comme cause, résumée dans l'entrée.
- **En jeu** : la réserve des contrées lit ce que l'histoire a laissé. Chasse, traque et bêtes de la route en dépendent. L'arrivée dans une ville met son pays à jour, à l'automne.
- **Mesures** sur Anteau à 2 000 ans : 107 à 145 ms selon la charge de la machine, budget 150 ms. Le résumé gagne environ 9 ko.

Choix pris en route : l'hiver des loups demande aussi une année froide, et il n'y en a qu'un par effondrement du gibier. La faim ne s'aggrave pas quand le gibier manque : le faire aurait déréglé l'histoire que V4-232 règle.

La forêt mise en défens par un État est une réponse à une crise : elle s'ajoutera au catalogue de V4-36, qui n'est pas encore fusionné.

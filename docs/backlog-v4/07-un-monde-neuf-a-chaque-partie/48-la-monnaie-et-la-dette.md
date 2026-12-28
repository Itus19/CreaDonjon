# ☑ V4-48 — La monnaie et la dette · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'économie simule richesse et commerce, pas la monnaie. Une fois le ticket fait, une guerre financée à crédit peut ruiner un État, et les prix bougent : c'est la source des catastrophes économiques voulues par l'auteur.

**À faire.**
- Par État : un trésor qui peut s'endetter, des prêteurs (villes marchandes, institutions de V4-39), une monnaie qu'on peut altérer.
- Conséquences : dévaluation et hausse des prix, banqueroute, ville créancière qui prend le pouvoir, révolte contre l'impôt. Chacune a sa cause au journal.
- En partie : les prix tirés par le moteur (carte des prix, commerce) suivent l'état de la monnaie du lieu ; les valeurs de base restent celles des règles.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur vingt graines, des crises économiques apparaissent sans être tirées au hasard : chacune suit une dette ou une altération (test).
- [x] Les prix d'une ville en crise diffèrent de ceux d'une ville prospère (test).

**Dépend de.** Rien ; V4-39 pour les prêteurs.

**Ce qui a été fait** (27 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §18, écrite par Opus et non par Fable.
- **La couche** `sim/monnaie.ts`, sans aucun dé : dette envers une ville marchande, altération des pièces et hausse des prix, banqueroute ou créancière au pouvoir, révolte de l'impôt. Chaque événement a sa cause au journal, qui remonte à la guerre, au tribut ou au fléau, et son entrée dans la frise.
- **Les prix du jeu** : cartes des prix, comptoir et rumeurs suivent la monnaie de l'État de la ville, et le récit sait pourquoi. La revente se compte en bonne monnaie, pour qu'une dévaluation n'enrichisse pas qui voyage.
- **Critères** : `sim/monnaie.test.ts` (vingt graines d'un grand monde de 681 villes, 150 ans) et `economie/prix.test.ts`.
- **Réglage** : toutes les fourchettes du banc tiennent. La couche coûte 36 à 50 ms sur Anteau.
- **Reste à d'autres tickets** : les prêteurs qui ne sont pas des villes (temples, guildes), avec V4-39 ; le prix écrit à la main et celui d'un service (une nuit d'auberge) restent fixes, comme depuis V4-85.

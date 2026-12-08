# ☐ V4-48 — La monnaie et la dette · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'économie simule richesse et commerce, pas la monnaie. Une fois le ticket fait, une guerre financée à crédit peut ruiner un État, et les prix bougent : c'est la source des catastrophes économiques voulues par l'auteur.

**À faire.**
- Par État : un trésor qui peut s'endetter, des prêteurs (villes marchandes, institutions de V4-39), une monnaie qu'on peut altérer.
- Conséquences : dévaluation et hausse des prix, banqueroute, ville créancière qui prend le pouvoir, révolte contre l'impôt. Chacune a sa cause au journal.
- En partie : les prix tirés par le moteur (carte des prix, commerce) suivent l'état de la monnaie du lieu ; les valeurs de base restent celles des règles.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur vingt graines, des crises économiques apparaissent sans être tirées au hasard : chacune suit une dette ou une altération (test).
- [ ] Les prix d'une ville en crise diffèrent de ceux d'une ville prospère (test).

**Dépend de.** Rien ; V4-39 pour les prêteurs.

**Ce qui a été fait** (à remplir à la clôture).

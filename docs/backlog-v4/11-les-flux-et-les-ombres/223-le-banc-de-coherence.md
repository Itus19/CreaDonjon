# ☐ V4-223 — Le banc de cohérence : toutes les couches ensemble, sur vingt graines, et la chaîne des causes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Chaque couche de l'histoire a ses tests et ses cibles de réglage (`specs/histoire-du-monde.md` §12.8), mais rien ne vérifie qu'ensemble elles restent plausibles, et chaque thème qui s'ajoute (07, 08, 09, 11) peut en déranger un autre sans qu'on le voie. Une fois le ticket fait, un banc dit en une commande si le monde reste cohérent, et pour tout fait, d'où il vient.

**À faire.**
- **`npm run apercu:coherence`** : l'histoire complète sur Anteau et sur vingt graines du monde d'essai, puis une liste de vérifications, chacune avec un seuil : population conservée par les migrations, chaque événement a une cause, aucune famine dans une ville qui a des voisines pleines et des liens ouverts, une guerre fait des morts, aucune ville ne s'enrichit en guerre perdue sans cause, la part de ruines par région, les fréquences du §12.8, le temps de chaque couche (§12.9).
- **La chaîne des causes** : `chaineDesCauses(journal, id)`, pure, qui remonte un événement jusqu'à trois causes (« la ville est désertée ← la famine ← la sécheresse et la route coupée par la guerre ← la guerre de succession »). Elle sert au banc, aux tests des autres tickets, et plus tard à la page MJ d'un événement.
- Le banc tourne à la main et en test léger (une graine) ; jamais contre la base (`docs/QUOTAS.md`).
- Chaque ticket des thèmes 07, 08, 09 et 11 ajoute ses vérifications au banc.

**Sous-tâches Haiku** : lancer le banc et résumer les écarts.

**Critères d'acceptation**
- [ ] Le banc passe sur l'histoire actuelle, ou ses écarts sont listés avec le ticket qui les reprend.
- [ ] La chaîne des causes d'une ruine remonte au moins jusqu'à sa cause et à la cause de sa cause (test).
- [ ] Le banc tient en moins d'une minute sur un portable ordinaire.

**Dépend de.** Rien (il lit ce qui existe).

**Ce qui a été fait** (à remplir à la clôture).

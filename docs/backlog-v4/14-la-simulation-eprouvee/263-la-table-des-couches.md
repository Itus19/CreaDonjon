# ☐ V4-263 — La table « couche, ce qu'on en voit en jeu » · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une couche qui ne change rien de perceptible coûte du réglage et du poids sans rendre le monde plus vrai pour qui joue (`docs/audit/2026-12-30-moteur-de-simulation.md` §5.1). Une fois le ticket fait, chaque couche a une ligne qui dit ce qu'elle change à l'écran ou dans une décision du moteur, et un verdict.

**À faire.**
- Dans `specs/histoire-du-monde.md` (nouvelle section), une table des 24 couches : ce qu'elle écrit dans le présent, qui le lit (fichier), ce que la personne qui joue en voit, combien de fois en cent jours (relevé de V4-262).
- Un verdict par couche : **se voit** ; **muette, à brancher** (avec l'effet visible proposé, dans les formes de `specs/grammaire-des-mecaniques.md`) ; **muette, à sortir du pas d'après le présent** (elle reste dans l'histoire d'avant, elle ne tourne plus en partie).
- Un ticket par couche « à brancher », à la suite de ce thème. Sortir une couche change l'histoire d'après le présent : c'est un choix de l'auteur, posé en une seule carte.

**Critères d'acceptation**
- [ ] La table est complète, chaque ligne cite un fichier lecteur ou dit « aucun ».
- [x] Les verdicts « muette » sont présentés à l'auteur avec une recommandation (aucune couche muette ; recommandation : n'en sortir aucune).

**Dépend de.** V4-262 pour les comptes ; la lecture du code peut commencer avant.

**Ce qui a été fait** (30 décembre, Fable ; le ticket reste ouvert jusqu'au relevé de V4-262).
- `specs/histoire-du-monde.md` §31 : la table des vingt-quatre couches, avec ce que chacune laisse au présent, ses lecteurs (fichiers), ce qu'on en voit, et un verdict.
- **Aucune couche n'est muette** à la lecture du code : il n'y a donc pas de couche à sortir du pas d'après le présent, et pas de carte à poser. Quatre n'arrivent que par le récit (`terres`, `regnes`, `religions` hors pèlerins, `courants`) : trois tickets les branchent, V4-325, V4-326 et V4-327 (ce dernier d'abord numéroté 324, pris au même moment par un autre fil).
- Une règle pour la suite (§31.5) : toute conception du thème dit par quel canal chaque fait nouveau arrive au jeu.
- **Reste** : la colonne « en cent jours », quand V4-262 aura tourné ; une couche lue par le code mais sans effet mesuré sera rouverte.
- **Limite** : les lecteurs ont été relevés par recherche de mots-clés sur les champs du présent, puis recoupés avec les sections « en jeu » de la spec. Un lecteur qui passe par une déstructuration peut manquer.

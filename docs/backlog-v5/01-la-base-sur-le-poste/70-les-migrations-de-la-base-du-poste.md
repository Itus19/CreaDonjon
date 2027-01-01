# ☐ V5-70 — Les migrations s'appliquent à la base du poste à chaque mise à jour · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** En ligne, l'auteur applique les migrations à la main. Une fois le ticket fait, la base du poste les reçoit seule au premier lancement d'une nouvelle version, et une copie faite juste avant permet de revenir en arrière.

**À faire.**
- Les migrations dans le paquet ; celles qui manquent, dans l'ordre, chacune dans sa transaction.
- Une copie de la base arrêtée avant de commencer ; les deux dernières gardées, avec la place libre vérifiée.
- Une migration qui échoue : la copie revient, l'app le dit et le jeu en ligne reste possible.
- Une base plus récente que l'app n'est pas ouverte.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une base neuve reçoit toutes les migrations du dépôt.
- [ ] Une partie de la version d'avant est intacte après la mise à jour.
- [ ] Une migration qui échoue laisse la base telle qu'elle était (test).

**Dépend de.** V5-67.

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V5-70 — Les migrations s'appliquent à la base du poste à chaque mise à jour · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** En ligne, l'auteur applique les migrations à la main. Une fois le ticket fait, la base du poste les reçoit seule au premier lancement d'une nouvelle version, et une copie faite juste avant permet de revenir en arrière.

**À faire.**
- Les migrations dans le paquet ; celles qui manquent, dans l'ordre, chacune dans sa transaction.
- Une copie de la base arrêtée avant de commencer ; les deux dernières gardées, avec la place libre vérifiée.
- Une migration qui échoue : la copie revient, l'app le dit et le jeu en ligne reste possible.
- Une base plus récente que l'app n'est pas ouverte.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une base neuve reçoit toutes les migrations du dépôt.
- [x] Une partie de la version d'avant est intacte après la mise à jour.
- [x] Une migration qui échoue laisse la base telle qu'elle était (test).

**Dépend de.** V5-67.

**Ce qui a été fait** (1er janvier 2027).

- `poste/src/noyau/migrations.ts` (ce qui manque, et le SQL qui le pose) et `poste/src/base/migrations.ts` (la copie, le retour). ADR 0237.
- Les migrations du dépôt sont dans le paquet (`resources/migrations`). Passées dans une seule session de `psql`, elles prennent 0,7 s sous Linux, contre 4 s une par une.
- **Essayé** (`npm run essayer:base`) : base neuve, migration ratée, retour à l'identique, version corrigée, app plus ancienne que la base. Une coupure pendant le retour se finit au lancement suivant.

**Limite.** L'écran ne dit encore rien d'une mise à niveau ratée, seul le journal le fait : la base est éteinte. V5-72 le montrera.

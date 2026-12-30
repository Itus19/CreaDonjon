# 0200 — Le régime en axes, des lois qui ont des gagnants et des perdants, une contestation par degrés

**Date :** 2026-12-30
**Statut :** proposée (V4-276). Prolonge l'ADR 0199 ; amende V4-87 (`EFFETS_DANS_L_HISTOIRE`).

## Contexte

Une loi ne naît aujourd'hui que d'une crise, son effet est un nombre unique pour tout l'État, et presque toute intervention y coûte de la stabilité et de la richesse, sans source : le défaut que l'auteur reproche à Democracy 4. Le moteur ne dit pas qui fait la loi, et la société est supposée à ordres partout.

## Options

- **Une liste de régimes nommés** (monarchie, république…) tirés par État : simple, mais des régimes sans cause, et tout régime hors de la liste est impossible.
- **Des agents par habitant** (Epstein, Victoria 3) : fidèle, mais hors du budget et contraire au choix des agrégats.
- **Des axes par État, des effets par groupe, un grief par loi et par groupe** (retenue).

## Décision

1. **Un groupe** a un genre, une clé, un poids et une organisation ; classes, institutions, métiers, fois, peuples, maisons, classes d'âge, asservis et bandes sont des groupes au même sens, déduits du présent (`groupesDe`).
2. **La forme de société se lit**, elle ne se tire pas : huit formes fermées. Les cinq parts restent la mesure partout, et le cas de la société à ordres.
3. **Le régime est dix axes fermés**, dont huit gardés par État parce qu'ils dépendent du chemin. Le départ est une table sur la forme et les valeurs ; seuls des faits du journal le déplacent. Les noms de régime se déduisent.
4. **Chaque loi déclare ce qu'elle change par genre de groupe** sur quatre échelles (bourse, sûreté, rang, liberté). Les colonnes `stabilite` et `richesse` d'`EFFETS_DANS_L_HISTOIRE` disparaissent : la stabilité bouge par la contestation, la richesse par l'abondance.
5. **Chaque effet porte sa source ou « choix maison » ; un effet contesté vaut zéro.** Deux sont sourcés et relus (Epstein 2002 pour le grief, Nagin 2013 pour la dissuasion).
6. **La contestation** : grief = tort × (1 − légitimité) ; on agit si grief − risque > seuil ; une échelle de sept degrés et sept issues fermées, chacune étant un fait ou une trace qui existe.
7. **Une loi peut être réclamée** par un groupe organisé ; le pouvoir la donne, la refuse ou la vend.
8. **Qui juge** et **qui a quels droits** se déduisent (rien n'est gardé).
9. **Les peuples sans ville** sont des bandes de trois genres de plus ; leur territoire attend la V5.
10. **Aucune couche nouvelle** : `edits`, `societe`, `politique`, `reponses`, `revoltes` et `bandes` lisent ces règles.

## Conséquences

- Moins de 3 ko de plus par monde (axes, vestiges, contestations en cours). Aucune migration : champs facultatifs de l'instantané, du résumé et du bloc « Régime ».
- Un réglage du monde, `politique` (simple par défaut, vivante).
- Les histoires changent dès que le réglage est *vivante* : V4-277 attend le banc de V4-262 et mesure l'écart sur dix graines.
- Le mot « fasciste » ne paraît pas dans le jeu : le régime de mobilisation porte le nom de son mouvement.

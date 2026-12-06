# ☑ V3.2-40 — Franchise, centres d'intérêt, normes et façades · `M` · sans modèle IA — **fait le 29 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus** (schéma du bloc, noyau).

- Septième pôle du bloc `personality` : `franchise ↔ dissimulation` (décision de l'auteur, 26 novembre) ; met à jour `specs/psyche-pnj.md` §2.
- Liste commune d'une trentaine de centres d'intérêt, jauge de −100 (dégoût) à +100 (passion), stockage des seules valeurs non nulles (§10.2). La sexualité est une entrée comme une autre, montrée seulement si les romances sont actives, le réglage « Récit » le permet et le personnage est adulte.
- Facette `intimacy` facultative : attirance (genres, aucun, neutre), situation (§10.1).
- Valeur montrée quand elle diffère de la vécue (§10.3), même mécanique que l'ADR 0111 ; normes par ville ; choix se conformer / cacher / assumer / militer, calculé ; le juste milieu calibré par des tests de répartition.
- L'IA reçoit les trois intérêts montrés les plus forts et le dégoût montré le plus fort de chaque présent.

**Critères d'acceptation**
- [x] Dans une ville tolérante, presque personne n'a de façade ; dans une ville pieuse et répressive, une minorité cache un goût condamné, quelques-uns militent. (`facade.test.ts` : tolérante 0,9 %, moyenne 5 %, pieuse et répressive 25 % de façades et 6 % de militants.)
- [x] La valeur vécue ne quitte jamais le serveur. (Vue publique, vue joueur, lecture des blocs hors MJ et hors auteur, ligne du PNJ dans le contexte du modèle.)
- [x] La fiche montre les quatre ou cinq intérêts les plus marqués, le reste se déroule.

**Sous-tâches Haiku** : libellés des intérêts et des bandes dans `messages/`, planche du catalogue.

**Réalisé** (ADR 0131). Septième pôle `frankness_concealment` (libellés ; un bloc ancien l'ajoute à son premier souvenir). Bloc `personality` : `interests` (trente clés, `src/core/psyche/interests.ts`, valeurs non nulles seulement) et facette `intimacy` (situation, pudeur ↔ liberté, engagement ↔ légèreté). Bloc « Régime » : `norms`, réglées par le MJ. À l'enregistrement d'un bloc `personality`, le serveur cherche la ville de la personne et écrit posture et valeur montrée (`facadeFor`, `withInterestFacades`). Hors MJ et hors auteur : valeurs montrées, sans sexualité ni intimité (`personalityForNonGm`). Le modèle reçoit dans la ligne du PNJ « aime : … ; déteste : … » (valeurs montrées) et, dans les secrets du MJ, ce qui est caché ou la posture prise ; la sexualité seulement si le réglage « Récit » permet les scènes intimes et que l'âge connu est d'au moins 18 ans. Écran : `CentresInteret` et `IntimiteChamps` dans l'éditeur, liste en lecture dans la vue publique, normes dans l'éditeur du Régime ; planche « Centres d'intérêt et intimité » (WikiVisuel).

**Écarts.** Les normes ne viennent pas encore de la faction au pouvoir (aucun lien ville → faction) : le MJ les règle. Changer les normes ne recalcule pas les habitants avant le prochain enregistrement de leur fiche. Pas encore codés : le goût qui baisse en se conformant, les créneaux clandestins et lieux cachés, les secrets servant de levier, les créneaux de routine ajoutés par une passion, l'attitude qui bouge quand une passion est partagée. L'orientation va dans `intimacy` avec V3.2-65. Planche du catalogue mise à jour dans le dépôt, pas encore republiée sur le canevas.

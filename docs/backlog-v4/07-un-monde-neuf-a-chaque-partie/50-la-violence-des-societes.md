# ☑ V4-50 — La violence des sociétés : celle qu'on admet, celle qu'on punit, celle qu'on tait · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut que la violence soit simulée comme elle existe dans une société (8 décembre). Aujourd'hui la simulation connaît les guerres, les révoltes et la répression d'un régime, mais une guerre ne laisse pas de morts ni de marques, et rien ne dit la violence ordinaire d'une ville. Une fois le ticket fait, chaque société a sa part de violence, admise, punie ou cachée, avec des causes et des traces.

**À faire.**
- **Fable d'abord** : une section de `specs/histoire-du-monde.md` qui fixe les formes de violence simulées, leurs causes et leurs traces. Proposition, par ville : la violence privée (rixes, vendettas, duels, violences dans les foyers), la violence du crime (brigandage, bandes, enlèvements), la violence du pouvoir (supplices publics, torture, purges, persécution d'un peuple, d'une foi ou d'une orientation), la servitude (esclavage, servage, travail forcé), la violence de guerre (sacs, massacres, viols de guerre, captifs).
- **Des causes, jamais un dé nu** : chaque forme monte ou descend avec la misère, la famine, la densité, le régime, les mœurs (V4-35), les rancunes entre peuples et les guerres récentes.
- **Des traces** : les guerres font des morts (couche population), des veuf·ves, des orphelin·es, des estropié·es, des réfugié·es, des rancunes et des légendes ; une persécution fait fuir (migrations) ; un sac marque une ville pour des générations (mémoire, V4-45).
- **De près, par individus** : un PNJ peut porter sa part (victime, témoin, bourreau, ancien soldat) dans son histoire et sa psyché ; c'est un secret, une cicatrice, une rancune ou un levier d'intrigue. Dans la scène, la violence ordinaire du lieu arrive par les événements de la vie de la ville, selon son niveau.
- **En partie** : ce que le personnage voit, subit ou commet reçoit la suite prévue par la loi du lieu (V4-47) et pèse sur sa réputation.
- **Bornes** : la simulation produit des faits ; ce que le récit montre suit les réglages « violence crue » et « thèmes durs » de la partie et leur ton (`src/core/campaigns/recit.ts`). Réglages coupés : les faits existent et se disent sobrement. Les violences sexuelles sont un fait de l'histoire et du passé d'une personne, que le récit nomme sans jamais le mettre en scène, quel que soit le réglage ; aucune ne vise un enfant.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une guerre fait baisser la population des villes touchées et laisse des traces lisibles un siècle plus tard (test).
- [x] Deux villes, l'une misérable sous un régime dur, l'autre prospère et stable, n'ont pas le même niveau de violence (test).
- [x] Chaque fait de violence cite sa cause dans une autre couche (test).
- [x] Le même fait est dit sobrement réglages coupés, et montré réglages allumés (test sur ce que le moteur donne à raconter).

**Dépend de.** V4-35 ; se lie à V4-36, V4-45 et V4-47.

**Ce qui a été fait** (28 décembre 2026, spec `specs/histoire-du-monde.md` §20).
- Une couche de plus dans l'histoire : le sac d'une ville prise, le massacre d'une minorité déjà désignée, la purge d'un pouvoir qui a tremblé. Chacun cite sa cause, fait des morts et des gens en fuite, et laisse une marque qui se lit un siècle plus tard.
- Au présent, chaque ville a son niveau de violence, par forme, avec ses causes et ce qu'elle en fait (admis, puni ou tu). Six événements de plus dans la vie des villes.
- Des gens croisés portent leur part de ce passé, en secret du MJ.
- Le même fait se dit sobrement ou sans détour, selon « violence crue » et « thèmes durs ». Les violences sexuelles se nomment au passé, jamais en scène, jamais pour un enfant.
- Le commerce d'êtres humains reste à V4-219. Aucune migration.

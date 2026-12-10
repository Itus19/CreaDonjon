# ☐ V4-144 — Le sort de zone d'un PJ à la table : plusieurs cibles, un jet de dégâts · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Détaché de [V4-120](120-le-sort-joue-par-l-executeur-unique.md) à sa clôture (10 décembre 2026). À la table, le sort de zone d'un personnage ne vise encore qu'une cible : la Boule de feu se lance contre un monstre, et la sauvegarde est demandée à qui le joue. Une fois le ticket fait, la personne qui lance coche les cibles (la zone les coche d'office d'après les jetons du plan, comme pour un monstre : `ciblesCocheesDOffice`, V4-127), les dégâts se lancent une fois (`runEffectList`, `sharedDice`) et chaque cible reçoit sa sauvegarde : demandée au joueur d'un PJ, tirée par le serveur pour un monstre.

**À faire.**
- Esquisses de l'écran d'abord (la rangée du sort du PJ dans le suivi d'initiative et la fiche jouable), puis le choix de l'auteur.
- `resolveTargetedRoll` : un `spell_save` sur plusieurs cibles, un seul `castSpell`, une demande de sauvegarde par cible PJ (`save_request`), la sauvegarde d'un monstre tirée par le serveur.
- Façonneur de sorts et Sort prudent sur les cibles cochées ; Sort intensifié sur une cible choisie.

**Critères d'acceptation**
- [ ] Une Boule de feu d'un PJ sur trois monstres et un PJ : un jet de dégâts au journal, trois sauvegardes tirées, une demandée.
- [ ] Avec des jetons sur le plan, les créatures de la sphère sont cochées d'office, alliés compris ; sans jetons, la liste est manuelle.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-120, V4-127.

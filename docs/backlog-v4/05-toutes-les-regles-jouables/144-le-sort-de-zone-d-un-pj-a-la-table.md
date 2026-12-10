# ☑ V4-144 — Le sort de zone d'un PJ à la table : plusieurs cibles, un jet de dégâts · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Détaché de [V4-120](120-le-sort-joue-par-l-executeur-unique.md) à sa clôture (10 décembre 2026). À la table, le sort de zone d'un personnage ne vise encore qu'une cible : la Boule de feu se lance contre un monstre, et la sauvegarde est demandée à qui le joue. Une fois le ticket fait, la personne qui lance coche les cibles (la zone les coche d'office d'après les jetons du plan, comme pour un monstre : `ciblesCocheesDOffice`, V4-127), les dégâts se lancent une fois (`runEffectList`, `sharedDice`) et chaque cible reçoit sa sauvegarde : demandée au joueur d'un PJ, tirée par le serveur pour un monstre.

**À faire.**
- Esquisses de l'écran d'abord (la rangée du sort du PJ dans le suivi d'initiative et la fiche jouable), puis le choix de l'auteur.
- `resolveTargetedRoll` : un `spell_save` sur plusieurs cibles, un seul `castSpell`, une demande de sauvegarde par cible PJ (`save_request`), la sauvegarde d'un monstre tirée par le serveur.
- Façonneur de sorts et Sort prudent sur les cibles cochées ; Sort intensifié sur une cible choisie.

**Critères d'acceptation**
- [x] Une Boule de feu d'un PJ sur trois monstres et un PJ : un jet de dégâts au journal, trois sauvegardes tirées, une demandée.
- [x] Avec des jetons sur le plan, les créatures de la sphère sont cochées d'office, alliés compris ; sans jetons, la liste est manuelle.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-120, V4-127.

**Ce qui a été fait** (10 décembre 2026, dans la PR de V4-120, esquisse A choisie par l'auteur).
- Écran : l'outil de dés unique, ouvert depuis la rangée du sort (suivi d'initiative du MJ, fiche jouable de la joueuse), garde ses pastilles (Surcharge, Métamagie) ; pour un sort à sauvegarde qui a une zone (`spell_casting.area`), « Cibler » devient une liste à cocher. La première cochée entraîne celles que la zone couvre sur le plan (`ciblesCocheesDOffice` côté MJ, `ciblesCocheesDOfficeJoueur` sur la vue filtrée, le lanceur pris dans sa propre sphère) ; puis « Lancer sur N cibles ».
- Requête : `extraTargetIds` (Zod, 29 au plus) sur les deux routes du jet ciblé ; la reprise d'un Contresort rejoue la même entrée.
- Serveur (`sortDeZoneALaTable.ts`) : un seul `castSpell` (dégâts lancés une fois) ; chaque créature qui n'est pas un PJ sauvegarde aussitôt par l'exécuteur (bonus, dés de Bénédiction, états, règles contre un sort) ; chaque PJ coché reçoit sa demande de sauvegarde, dégâts figés, ou rate d'office selon ses états ; Sort intensifié sur la première cible cochée. Défenses aux dégâts typés et « hors de combat » pour chaque cible.

**Limites.**
- Façonneur de sorts et Sort prudent à plusieurs cibles : on décoche les créatures épargnées (elles ne sont pas dans le sort).
- Les états imposés à plusieurs cibles se posent sans effet qui dure (comme à une cible seule) : pas de sauvegarde répétée ni de lien à la concentration à la table.
- Une sauvegarde imposée par une aptitude du lanceur (Mante de majesté, Embuscade magique) ne joue qu'à une cible seule.

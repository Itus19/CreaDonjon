# ☑ V4-267 — Concevoir les personnes qui pèsent : quelques centaines de vies qui causent l'histoire · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui les figures de l'histoire sont tirées après coup, d'après les événements : personne n'a rien causé, l'histoire est faite par des taux (`docs/audit/2026-12-30-moteur-de-simulation.md` §5.5). Dans Dwarf Fortress, des personnes agissent et l'histoire en sort. On ne simule pas chaque habitant, mais quelques centaines de personnes vivantes à la fois peuvent peser : souverains et héritiers, chefs de bande, prélats et prophètes, chefs de grandes maisons, maîtres d'institution. **Ce ticket change les histoires : il attend le oui de l'auteur sur la conception.**

**À faire.**
- ADR et spec : qui est une personne qui pèse, combien à la fois (budget : 300 vivantes sur Anteau), ce qu'elle porte (âge, espèce et longévité de V4-41, maison, psyché en quelques pôles tirés autour des mœurs de sa ville, ambition, rancunes, liens).
- Ce qu'elle décide, dans une liste fermée, à la place d'un taux : déclarer une guerre ou la refuser, usurper, réformer, persécuter, prêcher un schisme, fonder une institution, trahir, épouser. Le taux actuel devient la **pente** ; la personne en place fait pencher le tirage selon sa psyché, et elle est nommée comme cause.
- Comment les couches actuelles (`regnes`, `successions`, `bandes`, `courants`, `societe`, `puissances`) lui passent la main sans être récrites, et sans couche nouvelle au sens du gel (V4-261) : dire si c'est une couche ou un service lu par les autres.
- Ce que le jeu en reçoit : ces personnes sont les figures du wiki, leurs descendants et leurs rancunes existent au présent (V4-238, V4-235).
- **Comparer deux voies, et recommander.** Celle de Dwarf Fortress, ci-dessus : la personne décide, le fait en sort. Celle de Caves of Qud (Grinblat et Bucklew, 2017) : le fait est tiré d'abord, puis on lui trouve **après coup** une raison dans ce qu'on sait de la personne (ses domaines, ses amitiés, ses haines), et on en garde plusieurs versions contradictoires. La seconde ne coûte presque rien et ne change aucune histoire déjà réglée ; elle donne un mobile, pas une cause. Une voie mêlée est possible : la personne fait pencher les quelques décisions de la liste fermée, et tout le reste reçoit un mobile après coup. Les versions contradictoires se branchent sur la mémoire et le mensonge (V4-45).
- Coût visé et taille en instantané ; fourchettes du banc.

**Critères d'acceptation**
- [x] ADR proposé, spec écrite, « Lignes directrices » dans V4-268.
- [ ] Options et recommandation posées à l'auteur ; son choix noté.

**Dépend de.** V4-262 et V4-263 (avoir joué avant d'approfondir).

**Ce qui a été fait** (30 décembre, Fable ; validé par l'auteur le 31 décembre : la quatrième voie, passé remonté et présent décidé).
- `specs/histoire-du-monde.md` §33 : les deux voies comparées, et une voie mêlée recommandée, en deux temps.
- Une personne qui pèse est le titulaire d'un **siège** (huit sièges, trois cents vivants au plus), déduit d'une graine et d'un rang comme les chefs de bande ; elle porte un âge, une maison, quatre pôles tirés autour des mœurs de sa ville, une ambition, des rancunes (seules gardées).
- Huit décisions : le taux d'aujourd'hui devient la pente, multipliée par un facteur borné et symétrique, sur le même tirage ; la personne est nommée comme cause.
- **Un service, pas une couche** : le gel est respecté.
- Le mobile après coup et ses quatre versions pour tous les autres faits ; ce que le jeu en reçoit ; le poids (onze kilo-octets au plus).
- ADR 0212 (proposée). Lignes directrices dans V4-268 ; un ticket de plus, V4-362 (le premier temps, qui ne change aucune histoire).
- **Amendement (30 décembre, proposition de l'auteur)** : §33.2 bis, une quatrième voie, recommandée. Le passé garde la voie mêlée et gagne des vies remontées à rebours depuis les faits ; le présent, près du personnage, est décidé pour de bon par les personnes et les familles qui pèsent. Ticket V4-364 ; V4-362 gagne `vieDe`.
- **Limites dites.** Le nombre de sièges d'Anteau n'est pas compté, le temps n'est pas mesuré. L'article de Grinblat et Bucklew n'a pas été relu. Le choix de l'auteur est posé sur une carte.

# ☑ V3.2-97 — Les sorts en combat · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- En combat (ADR 0121), un sort prend l'action, l'action bonus ou la réaction que dit sa fiche ; les PNJ font leur jet de sauvegarde avec leur fiche allégée ; les dégâts et les états s'appliquent comme ceux d'une arme ; une zone touche les présents qu'elle désigne.
- La concentration tombe sur un jet de Constitution raté quand le personnage est touché.
- Les sorts lancés par les PNJ sont hors périmètre (ils viennent avec V3.2-73, le tour d'un PNJ).

**Critères d'acceptation**
- [x] Tests : Mains brûlantes sur deux gobelins, un réussit sa sauvegarde et prend la moitié des dégâts.
- [x] Perdre la concentration met fin à l'effet.

*Fait le 29 novembre.* Noyau : `castingCost` (le temps d'incantation de la fiche : action, action bonus, réaction, ou `long` pour une minute et plus), `spellAreaFromRaw` (la zone, relue dans les données brutes du SRD, faute de bloc typé), `concentrationSaveDc` et `concentrationCheck` (règles 2024 : DD 10 ou la moitié des dégâts, au plus 30 ; une sauvegarde, ni le 20 ni le 1 ne décident seuls) ; `interpretIntent` rend pour un sort tous les présents nommés (`targets`), et « les gobelins » désigne toute la bande. Serveur : la boucle du tour dépense ce que dit le sort ; un sort d'une minute est refusé en combat, sans rien dépenser ; une zone lance les dégâts une fois et fait sauvegarder chaque présent visé (sa fiche allégée), avec ses dégâts et ses états, sous sa clé de combat ; un état imposé par un sort de concentration est tenu par un effet durable chez la cible (`concentration`, source le personnage), que la rupture retire avec l'état ; touché par un PNJ, le personnage concentré fait un jet de Constitution par coup (le serveur lance le dé), et la perd au premier raté ou à 0 PV, par le point unique `breakConcentration`. Écran : « action bonus », « réaction », « hors combat », et « +N dans la zone ». *Limites* : la durée chiffrée d'un sort (1 minute = 10 rounds) n'est pas encore décomptée, l'état ne tombe qu'avec la concentration ; « Annuler ce tour » ne retire pas l'effet posé sur une ligne de combat.

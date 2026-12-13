# ☑ V4-178 — La conduite imposée au personnage, à la table et par les PNJ lanceurs · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-114 (13 décembre 2026). Les briques C18 (conduite imposée) et G4 (table tirée) sont dans le noyau, et le solo les joue quand le personnage les lance sur des PNJ. Restent les autres sens et les autres écrans.

**À faire.**
- **Le personnage sous un ordre** : un PNJ lance Injonction, Suggestion ou Confusion sur le personnage ; à son tour, le solo lui dit l'ordre et réduit ses choix au geste imposé (Confusion : le d10 tiré par le serveur au début de son tour). Écran : esquisses d'abord (règle de l'auteur).
- **Les PNJ lanceurs** : `resoudreSortDePnj` et le choix de sort des PNJ lisent `SpellSummary.orders` (l'ordre choisi par le moteur selon le but de combat : « Fuis » pour un PNJ qui protège, « À terre » pour qui veut capturer).
- **À la table** : l'ordre posé par la joueuse ou le MJ, et le d10 de Confusion lancé par le serveur à la bascule de tour, dans l'écran de bataille (esquisses d'abord).
- **L'errance de Confusion** (d10 = 1) : le jeton se déplace de toute sa Vitesse vers la direction tirée, sur le plan, avec les attaques d'opportunité qu'elle provoque.
- **Suggestion** : la fin sur dégâts seulement quand ils viennent du lanceur ou de ses alliés (aujourd'hui : tous dégâts subis).
- **Domination** (personne, bête, monstre) et **Renvoi des morts-vivants** : un ordre « combat pour la source » et la fuite du Renvoi, avec leurs données.

**Critères d'acceptation**
- [x] Un PNJ lance Injonction « À terre » sur le personnage, qui rate sa sauvegarde : son prochain tour ne propose que se jeter à terre.
- [x] Un mort-vivant renvoyé fuit à son tour, en solo.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-114 ; V4-158 pour la table.

**Ce qui a été fait** (13 décembre 2026, dans la PR 371 de V4-114, à la demande de l'auteur : « Compléter d'abord »).
- **Les PNJ lanceurs** : `sortsJouables` marque les sorts de conduite ; `sortDuTour` les joue d'abord quand le personnage n'en subit aucune ; `ordreDuPnj` choisit l'ordre d'après le but de combat (vaincre : « À terre », défendre et survivre : « Fuis », piller : « Lâche », arrêter : « Cesse le combat »), dit dans la phrase. La conduite est posée sur le personnage (clé de son entité) ou sur un allié, y compris après une fenêtre de réaction (contresort, sauvegarde).
- **Le personnage sous un ordre, en solo (esquisse A)** : au début de son tour, le serveur tire le d10 de Confusion (`tirerALaBascule`, rangé sur l'effet avec la marque du tour) ; le fil rend `conduiteDuPj`, et `BandeauDeConduite` l'affiche au-dessus de la phrase avec « Obéir ». Un ordre qui prend le tour (Approche, Lâche, Fuis, À terre, Halte, Erre) joue le geste imposé quelle que soit la phrase (`gesteImposeDuPj`, le jeton bouge sur le plan) ; Suggestion et Domination refusent une attaque ou un sort sur le camp de la source (409 et sa raison) ; Confusion 7-8 n'autorise que la créature tirée.
- **À la table (esquisse A)** : `advanceCombatTurnWithPcStart` tire le d10 à la bascule de tour pour la créature qui commence (personnage ou PNJ) et l'écrit au Journal ; la ligne de l'écran de bataille du MJ porte la pastille (`pastilleDeConduite` : « Confusion · d10 = 4 : ne bouge pas, ne fait rien », « Injonction · « À terre » »), lue avec les zones du plan, sans requête de plus.
- **L'errance** (d10 = 1) : `pointDErrance` ; le jeton va de toute sa Vitesse vers la direction tirée (`stepToward`), et quitter l'allonge du personnage ouvre son attaque d'opportunité.
- **Suggestion** : `ends_on` avec `by: "source_side"` ; un événement de dégâts porte ses auteurs (`by`), et la fin ne tombe que sur les dégâts du camp de la source.
- **Domination** (bête, personne, monstre) : ordre `serve` (le dominé se bat pour le camp de sa source et ne teste plus son moral) ; la sauvegarde répétée `on: "damage_taken"` se refait à chaque dégât subi.
- **Renvoi des morts-vivants** : déjà joué par V4-171 (le renvoyé s'éloigne de toute sa Vitesse) ; rien à ajouter.
- Tests : `npcSpellsConduite`, `npcSpellCastingConduite`, `soloNpcTurnsConduitePnj`, `soloNpcTurnsErrance`, `conduiteDuTourJoue`, `conduiteALaBascule`, `zonesDuPlanConduites`, `ecranBataille`, et `durableEffects`, `conduiteSrd`, `soloNpcTurnsConduite` complétés.
- **Limites, en ticket V4-180**, faites ensuite dans la même PR.

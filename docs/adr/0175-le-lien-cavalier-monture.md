# ADR 0175 — Le lien cavalier-monture et les combats particuliers

**Statut** : proposée (V4-188, 16 décembre 2026).

**Contexte.** Le SRD 5.2.1 (« Combat monté », « Combat sous l'eau ») demande trois données que le jeu n'avait pas : qui porte qui, qui est sous l'eau, et l'abri quand les positions ne sont pas posées sur le plan.

**Options.** Une colonne `mounted_on` sur `combat_participants` (migration) ou des marques dans les états des lignes, comme l'engloutissement (ADR 0171). Pour l'abri sans plan : une donnée nouvelle du lieu, ou les éléments déjà écrits de la pièce (`rooms.features`, V3.2-122).

**Décision.**
- Le lien vit dans les états : `en_selle_sur:<ligne>[:<mètres>]` sur le cavalier (les mètres que la vitesse de la monture ajoute à la sienne), `monture_de:<ligne>:controlee|libre` sur la monture. Aucune migration. Une monture contrôlée (dressée, du même camp) n'a plus de tour : `jouerTourDesPnj` la saute, son esquive tombe au début du tour du cavalier ; son initiative n'est pas réécrite (l'ordre du round resterait faux). Le cavalier se déplace à la vitesse de la monture (`mouvementEnSelle`, au tour neuf) et elle le suit sur le plan.
- La chute de selle se tranche après le tour des PNJ (`trancherLesSelles`) : marque `selle_secouee` posée par `deplacerDeForce`, ou À terre sur l'un des deux. Le lien tombe à la fin du combat.
- Sous l'eau : marque `sous_l_eau` sur une ligne (la table), et en solo le personnage plongé (`scene.sousLEau`) avec quiconque se bat à son contact ; `applyResolvedEffects` leur ajoute la Résistance au feu.
- Sans positions, les éléments de la pièce, son nom et celui du lieu donnent un abri (mots dans `armes-et-armures-2024.json`) à une cible qui n'est pas au contact de son attaquant.

**Conséquences.** Rien à migrer ; le lien se lit en mémoire avec les lignes déjà chargées. Une monture de PNJ (un cavalier ennemi) et la table attendent les esquisses de V4-188.

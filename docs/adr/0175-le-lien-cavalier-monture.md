# ADR 0175 — Le lien cavalier-monture et les combats particuliers

**Statut** : acceptée (V4-188, 16 décembre 2026 ; la table le 17, esquisses 1A et 3A choisies par l'auteur).

**Contexte.** Le SRD 5.2.1 (« Combat monté », « Combat sous l'eau ») demande trois données que le jeu n'avait pas : qui porte qui, qui est sous l'eau, et l'abri quand les positions ne sont pas posées sur le plan.

**Options.** Une colonne `mounted_on` sur `combat_participants` (migration) ou des marques dans les états des lignes, comme l'engloutissement (ADR 0171). Pour l'abri sans plan : une donnée nouvelle du lieu, ou les éléments déjà écrits de la pièce (`rooms.features`, V3.2-122).

**Décision.**
- Le lien vit dans les états : `en_selle_sur:<ligne>[:<mètres>]` sur le cavalier (les mètres que la vitesse de la monture ajoute à la sienne), `monture_de:<ligne>:controlee|libre` sur la monture. Aucune migration. Une monture contrôlée (dressée, du même camp) n'a plus de tour : `jouerTourDesPnj` la saute, son esquive tombe au début du tour du cavalier ; son initiative n'est pas réécrite (l'ordre du round resterait faux). Le cavalier se déplace à la vitesse de la monture (`mouvementEnSelle`, au tour neuf) et elle le suit sur le plan.
- La chute de selle se tranche après le tour des PNJ (`trancherLesSelles`) : marque `selle_secouee` posée par `deplacerDeForce`, ou À terre sur l'un des deux. Le lien tombe à la fin du combat.
- Sous l'eau : marque `sous_l_eau` sur une ligne (la table), et en solo le personnage plongé (`scene.sousLEau`) avec quiconque se bat à son contact ; `applyResolvedEffects` leur ajoute la Résistance au feu.
- Sans positions, les éléments de la pièce, son nom et celui du lieu donnent un abri (mots dans `armes-et-armures-2024.json`) à une cible qui n'est pas au contact de son attaquant.

- À la table (esquisse 1A) : les mêmes marques, posées par la route `combats/[id]/selle` (monter, descendre, ordres, bascule Contrôlée / Libre du MJ). `moveTurn` saute la monture contrôlée ; l'écran la montre en retrait sous son cavalier. Les deux jetons n'en font qu'un : celui qui bouge emmène l'autre. La chute d'un PJ passe par la fenêtre de sauvegarde habituelle (effet `selle`, marque d'attente `selle_en_peril`) ; un PNJ la jette au serveur. Elle se demande après les états du MJ, un jet ciblé, une poussée, et à la bascule de tour en filet. L'ordre d'une monture se date sur le compte de tour du cavalier (`monture:action`).
- Sous l'eau à la table (esquisse 3A) : le MJ pose la marque comme un état.

**Conséquences.** Rien à migrer ; le lien se lit en mémoire avec les lignes déjà chargées. Un cavalier poussé quitte la selle (la règle n'en dit rien : lecture retenue). Un cavalier qui quitte la selle retombe à 1,5 m de sa monture, sur une case libre (`placeDeChute`). En solo, un PNJ monte de lui-même une monture dressée de son camp à son contact quand aucun ennemi n'est au sien.

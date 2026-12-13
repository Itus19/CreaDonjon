# ☐ V4-159 — Le dé de la table : saisir le dé seul, l'app applique les règles · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** À la table, une joueuse peut lancer un vrai dé et l'annoncer. Aujourd'hui la saisie du vrai dé existe pour l'initiative et les sauvegardes (`SaisieVraiDe`), pas pour les attaques ni les dégâts de l'outil de dés.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Dans `OutilDes` : à côté de « Lancer », une entrée « Dé de la table » pour le d20 d'attaque ou de test, et pour chaque dé de dégâts. On saisit le dé seul, jamais le total : le serveur ajoute bonus, avantage et dés en plus (Bénédiction, Marque du chasseur).
- Serveur : les routes de jet ciblé acceptent un dé donné (Zod, bornes 1..faces, nombre de dés exact), le marquent `by_hand` au journal et déroulent la même résolution. Avec l'avantage : deux dés saisis.
- Règle 8 : un dé saisi vient d'une personne, pas d'un modèle ; le code arbitre toujours. Le MJ peut saisir pour n'importe quel PJ ou monstre ; une joueuse seulement pour son PJ.
- Le dé saisi s'affiche dans la forme et la teinte de l'outil, sans le défilement.

**Sous-tâches Haiku** : libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Le MJ fait attaquer un PJ, saisit 14 : le journal donne « 14 + 7 = 21, touché », et les PV de la cible baissent après les dégâts saisis ou lancés.
- [ ] Un 20 saisi donne un coup critique ; un 1 un échec.
- [ ] Une valeur hors bornes est refusée par le schéma.
- [ ] Le journal distingue un dé saisi d'un dé lancé.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158.

**Ce qui a été fait.**

*Premier temps, le serveur (12 décembre 2026).* Le ticket reste ouvert pour l'écran (Sonnet), qui attend V4-158.
- Noyau : `src/core/dice/deLaTable.ts`. `rngDeLaTable` est un `Rng` qui sert d'abord les dés saisis, dans l'ordre, quand la forme du dé demandé est la même, puis laisse le hasard du serveur lancer le reste. La résolution est donc exactement la même qu'un jet lancé par l'app (même motif que `rngRejoue`, Sort renforcé). `zDesDeLaTable` borne chaque dé (forme connue, 1 à faces, 40 dés au plus).
- Routes `targeted-roll` (MJ, pour tout PJ ou monstre) et `player-targeted-roll` (une joueuse, son PJ ou sa créature pilotée) : champ `tableDice` (`[{ faces, value }]`). Une attaque prend un ou deux d20, jamais de dégâts ; des dégâts, des soins, un sort à sauvegarde, aucun d20.
- Les d20 vont au jet d'attaque (arme, sort, monstre), les autres dés à la formule principale des dégâts (arme, sort, monstre, soins). Ce que le jet demande en plus (Bénédiction, Marque du chasseur, second d20 d'un avantage que le MJ n'avait pas prévu) est lancé par le serveur.
- Journal : « Brunhild attaque Gobelin 1 (Épée courte) : 14 (dé de la table) + 5 = 19 contre CA 15 — touché. », puis « Dé de la table : d20 : 14 ; le reste lancé par l'app. ». Un dé saisi que le jet n'a pas demandé est dit ignoré. `dice_rolls.detail.byHand` pour un jet de monstre ; `by_hand` dans le jet journalisé. Aucune migration.
- Tests : `deLaTable.test.ts` (noyau), `lib/combats/schemas.test.ts` (bornes), `targetedRoll.integration.test.ts` (14 saisi, 20 critique, 1 échec, dégâts saisis appliqués puis annulés).

*Reste, l'écran (après V4-158)* : l'entrée « Dé de la table » de `OutilDes` à côté de « Lancer », et `SaisieVraiDe` qui passe au dé seul pour les sauvegardes.

*Second temps, l'écran (13 décembre 2026).* Dans l'outil de dés, sous « Cibler · Lancer · Effacer », la ligne « Dé de la table » : un champ d20 (deux avec l'avantage ou le désavantage, tous exigés), puis, sous « Lancer les dégâts », un champ par dé de la formule principale (doublés au critique ; un dé laissé vide est lancé par l'app). Les dés partent dans `tableDice`, pour le MJ comme pour une joueuse. Logique pure dans `lib/ui/deDeLaTable.ts` (tests), composant `SaisieDeLaTable`. `SaisieVraiDe` était déjà au dé seul par défaut. Contrôle à l'écran : V4-166.

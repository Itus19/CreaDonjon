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

**Ce qui a été fait** (à remplir à la clôture).

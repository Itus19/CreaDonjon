# ☐ V4-163 — L'écran de combat des joueuses : téléphone, tablette, ordinateur · `L` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les joueuses jouent surtout sur téléphone autour de la table, une sur tablette. Leur écran de combat (`CombatJoueur`) reçoit le plan et le volet commun.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**Disposition amendée le 12 décembre 2026 (choix C de l'auteur)** : `/mnt/project-files/poser-les-jetons/esquisses-bataille-a-distance.html`, esquisse C. Elle l'emporte sur la maquette pour la tablette et l'ordinateur ; la maquette fait foi pour tout le reste.

**À faire.**
- Téléphone, à son tour : ordre du tour, plan, une poignée à glisser entre le plan et la fiche (bornes : ni l'un ni l'autre ne disparaît, rien sous la barre du bas ; position retenue sur l'appareil), puis le volet de combat (V4-157). Sous la poignée, la zone est écrite à onglets (« Combat » pour le volet, « Zones », « Règles ») pour que V4-165 y ajoute l'onglet « Fil » du jeu à distance sans la refaire.
- Téléphone, hors de son tour : le plan en grand en haut, une ligne compacte (bouclier, anneau de PV), puis l'historique des actions visibles de la table ; un bouton « Ma fiche ».
- Tablette en paysage et ordinateur : les trois colonnes de l'écran du MJ dans sa disposition amendée (au centre le plan, la poignée, puis la zone à onglets « Ce qui vient de se passer », Zones et effets, Règles), sans ce qui lui est réservé (tour suivant, ajout de créature, menace, obstacles, « En attente », PV chiffrés des autres) ; le volet est toujours sa propre fiche. En portrait : la disposition du téléphone.
- Plan : elle ne déplace que son jeton (RLS existante), dans la limite de son mouvement ; pincer pour zoomer, glisser le fond pour déplacer.
- Barre du bas (`BarreFlottante`, `PlayerShell`) gardée telle quelle ; pendant un combat l'entrée « Perso » s'appelle « Combat » et porte une pastille.
- « C'est ton tour » : si elle est ailleurs dans l'app quand son tour arrive, une fenêtre la ramène (« Aller au combat », « Dans un instant »), sur le signal temps réel existant, sans sondage.
- La vue filtrée reste la seule source (`combat_player_view`) : jamais les PV ni la CA d'un adversaire (règle 5).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Sur un téléphone de 390 px, la poignée agrandit le plan ou la fiche et s'arrête à ses bornes.
- [ ] Hors de son tour, l'historique remplace la fiche ; à son tour, le volet revient.
- [ ] Depuis le wiki, l'arrivée de son tour ouvre la fenêtre et « Aller au combat » y mène.
- [ ] Sur tablette en paysage, les trois colonnes s'affichent sans bouton réservé au MJ.
- [ ] Elle ne peut pas déplacer le jeton de quelqu'un d'autre.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-155, V4-157, V4-162.

**Ce qui a été fait** (à remplir à la clôture).

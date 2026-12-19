# ☐ V4-195 — Les briques qui manquent aux sorts de classe des niveaux 0 à 3 · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Déjà fait dans la PR de V4-194** (« Compléter d'abord ») : dé retiré du jet (Imprécation, Rapetissement, Rayon affaiblissant), voir l'invisible (Détection de l'invisibilité), Vitesse doublée (Hâte), une seule attaque (Lenteur), Modification d'apparence, Thaumaturgie ; puis dégâts réduits d'un dé (Résistance) et Souffle du dragon pour le lanceur ; puis Crosse des druides ; puis Stabilisation (effet `stabilize`) et Image miroir (répliques contre les attaques des PNJ en solo) ; puis Clignotement et Coup au but en solo ; puis Sanctuaire (JS du PNJ qui vise le personnage) et Lenteur sur la multiattaque d'un PNJ, en solo ; puis Lueur d'espoir (le personnage qui se soigne lui-même en solo), Éruption ensorcelée (dés qui explosent), Couteau de glace (voisines en solo) et Résistance une fois par tour à la table ; puis Image miroir contre les sorts d'attaque des PNJ, Clignotement contre leurs zones, et Fou rire (JS aux dégâts, se relever refusé) en solo ; puis Lenteur (25 % d'échec des sorts somatiques en solo) et la léthargie de Hâte ; puis Lien de protection (dégâts reportés sur le lanceur, en solo et pour le MJ), la Pointe de Repli expéditif et Couteau de glace lancé par un PNJ (voisines en solo).

**Objectif.** Suite de V4-194, qui a écrit en données tout ce que les briques existantes savaient dire. Ce qui reste des sorts des niveaux 0 à 3 demande du moteur : finir ces listes, sorts non écrits et sorts partiels.

**À faire.**
- **Sort non écrit** : Glyphe de garde (rune explosive ou sort stocké, posé comme un piège sur un lieu : il faut une fiche de piège qui prenne le DD du lanceur et un déclencheur choisi).
- **Clignotement** et **Coup au but** à la table (le d6 et le passage, l'attaque par la caractéristique d'incantation, à la main) ; en solo, la reprise après une réaction perd le passage. Crosse des druides : choix des dégâts de force et fin du sort quand l'arme est lâchée, à la main.
- **Image miroir** : les répliques à la table (le d6 se lance à la main) ; en solo, un sort d'attaque de PNJ repris après un Contresort raté ne les lance pas. **Stabilisation** : hors combat (les PV d'un compagnon ne sont lus que sur sa ligne de combat) ; un joueur à la table qui stabilise un autre PJ laisse le MJ écrire ses jets contre la mort.
- **Résistance** : la sauvegarde à laquelle la personne qui joue répond elle-même à la table ne voit pas le compte de tour.
- **Souffle du dragon** donné à une autre créature que le lanceur (l'exhalaison n'est offerte qu'à qui connaît le sort).
- **Modification d'apparence** : les armes naturelles (1d6 à mains nues par la caractéristique d'incantation).
- **Lumière portée** par une créature ou un objet qui bouge : Lumière, Flamme éternelle, Lumière du jour sur un objet.
- **Autres manques nommés dans `coverage.gaps`** : dégâts écrits par une personne qui joue à la table (Lien de protection), soins au maximum de Lueur d'espoir hors du personnage qui se soigne lui-même en solo, sauvegarde de l'assaillant à la table et pour un compagnon (Sanctuaire), réaction forcée (Murmures dissonants), Fou rire à la table (dégâts écrits par une personne qui joue, se relever), voisines de la cible à la table (Couteau de glace), sauvegarde des non-consentants (Agrandissement/Rapetissement), réussite automatique des adversaires (Discours captivant), suivi de la cible (Épine mentale), dégâts de l'illusion (Force fantasmagorique), suppression et indifférence (Apaisement des émotions), sauvegarde de Détection des pensées, Lévitation, les trois manques de Malédiction, ceux de Terreur, l'action en plus de Hâte, Motif hypnotique (zone, secouer), Tempête de neige (Concentration), Lenteur à la table (multiattaque d'un PNJ, 25 % d'échec des sorts), Apaisement des émotions (état déjà posé sur un PNJ), Animation des morts (contrôle de 24 heures).
- **Restes partiels du paladin et du rôdeur** : Invocation d'animaux (Avantage du lanceur près de la meute), Lumière du jour (Ténèbres dissipées), Passage sans trace (pistage), Croissance d'épines (reconnaître le sol piégé) ; et les partiels plus anciens Ténèbres, Toile d'araignée, Forme gazeuse, Esprits gardiens.
- **En solo** : choisir la variante d'un sort de sauvegarde (Cécité/Surdité) ou de compétence (Assistance) d'après l'intention, au lieu de la première.
- Noyau d'abord, tests en premier, en réutilisant les briques ; une interface nouvelle passe d'abord par des esquisses. Après fusion : import des sorts, relevé régénéré, Project status republié.

**Critères d'acceptation**
- [ ] Les sorts de classe des niveaux 0 à 3 sont jouables au relevé de couverture, sauf ce que les Limites nomment avec son ticket.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-194.

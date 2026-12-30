# ☐ V4-278 — Concevoir ce qui dépasse les États : alliances, ligues, ordres et droit commun · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : simuler les organisations qui dépassent un État, alliances militaires ou économiques, et des corps fondés sur des valeurs communes. Une fois le ticket fait, une spec dit quels pactes et quels corps peuvent exister entre États et par-dessus eux, ce qui les fait naître, ce qu'ils changent, et comment ils finissent. Aucun code : V4-279 code d'après ce document. Suite de [V4-276](276-concevoir-les-lois-et-la-contestation.md), qui traite l'intérieur d'un État.

**Où en est le moteur** (relu le 30 décembre, `sim/guerres.ts`, `sim/politique.ts`, spec §5.6, §23, §25). Une relation chiffrée entre deux États voisins ; au-dessus de 0,6 ils sont « alliés » et l'un suit l'autre à la guerre, sans pacte nommé ni durée ; la vassalité et le tribut après une défaite ; l'embargo ; les mariages de maisons et les droits sur un trône ; des religions et des courants qui passent les frontières ; des bandes et des compagnies qui les passent aussi. Rien n'a de nom, de membres, de règle ni de siège : une alliance n'existe que le temps d'un chiffre.

**À concevoir.**
- **Les pactes entre États**, liste fermée, chacun avec ses membres, sa date, sa cause, ses clauses et sa fin : pacte de défense, pacte d'attaque contre un ennemi nommé, non-agression, trêve jurée, garantie d'un petit par un grand, mariage d'alliance (existe), tribut et tutelle (existent), traité de commerce, union de péages, monnaie commune ou reconnue (lire `sim/monnaie.ts`), droit de passage, accord sur un fleuve ou un col, remise des fugitifs, rachat des captifs (lire §13.6).
- **Les ligues de villes ou d'États** qui durent et ont une règle : ligue marchande à la façon de la Hanse (comptoirs, privilèges, blocus), ligue de défense à la façon des cantons ou de la ligue de Délos (qui peut devenir l'empire du plus fort), fédération où chacun garde ses lois (rejoint l'axe « échelle » de V4-276), union de deux couronnes.
- **Les corps qui ne sont d'aucun État** : une Église ou un culte avec sa hiérarchie, son droit et ses tribunaux ; des ordres militaires ou hospitaliers ; un conseil des cultes ou un concile ; des guildes et des banques de plusieurs villes ; un cercle de mages, une université et ses franchises ; des compagnies marchandes à charte ; des confréries de pèlerins. Nos institutions (§27) sont par ville : dire comment l'une d'elles devient un corps de plusieurs villes.
- **Un droit commun et ses assemblées** : ce qui ressemble à l'ONU dans un monde de ce genre. La paix et la trêve de Dieu, l'amphictyonie grecque autour d'un sanctuaire, la diète d'empire, un congrès après une grande guerre, l'arbitrage par un tiers respecté (un temple, un dragon, une cité neutre), l'immunité des hérauts et des ambassades, les usages de la guerre (rançon, quartier, villes ouvertes), les foires franches et les lieux neutres. Sur des **valeurs communes** : une foi, une langue, un ennemi, une catastrophe vécue ensemble, un interdit partagé (par exemple la nécromancie, ou la servitude).
- **Et ce que l'auteur n'a pas cité**, à trier : sphères d'influence et protectorats, colonies et comptoirs, États tampons, rivalités héritées, blocus et sanctions, otages et enfants élevés à la cour de l'autre, espions et ambassades à demeure, unions douanières, accords contre une bande ou un monstre, exilés et gouvernements en fuite, diasporas qui tiennent le commerce entre deux pays.

**Ce qui les fait naître et tenir** (cohérent avec l'histoire, jamais un tirage seul).
- Une alliance naît d'une menace commune et meurt avec elle ; on s'allie contre le plus menaçant, pas contre le plus fort (Walt, *The Origins of Alliances*) ; on s'allie plus volontiers entre proches par les mœurs, la foi et le régime, mais l'intérêt l'emporte.
- La coopération tient quand on se revoit longtemps et que la trahison se paie (Axelrod, *Donnant donnant* ; Keohane, *Après l'hégémonie*) : une ligue donne de la mémoire et des sanctions. La réputation d'un État qui a rompu un pacte existe déjà à demi (rancunes) : l'étendre.
- Un corps commun naît souvent après une grande guerre ou un fléau, porté par le vainqueur ou par un culte, et s'use quand son garant faiblit.
- Les biens gérés en commun (un fleuve, une route, une forêt) tiennent par des règles locales, des sanctions graduées et des arbitres (Ostrom, *Gouverner les communs*).
- Chaque pacte a un coût et un gagnant : qui paie, qui commande, qui est entraîné dans la guerre d'un autre. Un pacte peut être contesté à l'intérieur (V4-276 : un groupe lésé par un traité de commerce).
- Les références sont citées de mémoire : à vérifier à la source, et à transposer avec prudence, la plupart parlent d'États modernes.

**Les jeux à regarder.** **Europa Universalis IV** (alliances, coalitions contre l'expansion, Saint-Empire avec diète, réformes et électeurs, ligues marchandes) ; **Crusader Kings 3** (alliances par mariage, papauté, ordres, croisades) ; **Victoria 3** (blocs de puissance, unions douanières) ; **Stellaris** (fédérations de plusieurs sortes, communauté galactique avec résolutions et sanctions : le plus proche d'une ONU) ; **Civilization** (congrès mondial). Dire ce qu'on prend et ce qu'on ne prend pas.

**Le poids et la place.** Quelques dizaines de pactes et de corps par monde, pas plus : des listes courtes dans l'instantané, lues par les couches qui existent (`politique`, `guerres`, `economie`, `monnaie`, `religions`, `societe`). Aucune couche nouvelle (V4-261). Le présent rejoint la diplomatie de la carte (§6) tant que la convergence existe (V4-265).

**Au présent du jeu.** Ce que le personnage voit : une ambassade en ville, un comptoir de la ligue avec ses propres juges, un sauf-conduit, un ordre qui recrute, un congrès qui se tient, une frontière qu'un traité ouvre ou ferme, un prix que l'union de péages change. Les corps deviennent des factions du wiki à la découverte, comme les institutions (V4-39).

**À rendre.** Une section de `specs/histoire-du-monde.md` ; le catalogue fermé des pactes et des corps, avec pour chacun ses causes, ses effets (source ou « choix maison », même règle que V4-276) et ses fins ; les lignes directrices de V4-279.

**Critères d'acceptation**
- [ ] Le catalogue est fermé ; chaque entrée dit ce qui la fait naître, ce qu'elle change, ce qui la finit.
- [ ] Une ligue marchande, une alliance de défense, un corps religieux de plusieurs États et une assemblée commune sont décrits de bout en bout.
- [ ] Chaque effet porte sa source ou « choix maison ».
- [ ] Ce qui existe déjà (relation, tutelle, tribut, mariages, religions) est repris, pas doublé.
- [ ] Aucune couche nouvelle ; rien de stocké qui se recalcule (règle 16).

**Dépend de.** À lire avec V4-276 (régimes, échelle, légitimité) ; peut se concevoir en même temps.

**Ce qui a été fait** (à remplir à la clôture).

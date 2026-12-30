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

**L'approvisionnement se négocie** (demande de l'auteur, 30 décembre). Aujourd'hui une ville reçoit toute seule le surplus d'une autre, selon la distance et l'ouverture des routes (V4-84) : personne ne demande, personne ne refuse, rien ne s'échange contre rien. La conception pose l'accord d'approvisionnement entre États, pour les denrées qui comptent (grain, sel, fer, bois, et les denrées nommées) :
- **Le besoin ouvre la demande** : un État en manque d'une famille de denrées cherche qui en a de trop, d'abord chez ses amis, puis chez qui en a, même hostile.
- **Ce qu'il offre en retour** : une autre denrée qu'il a en trop (troc d'État), des pièces, une dette, un droit (passage, comptoir, pêche), une ville en gage, un mariage, une alliance, sa soumission. Qui n'a rien à offrir n'obtient rien, ou le paie de sa liberté.
- **Qui accepte, et à quel prix** : d'après les relations, les mœurs, le besoin de l'autre, et la force (un grenier plein face à un voisin affamé est aussi une arme : le moteur en fait déjà une cause de guerre).
- **Ce que l'accord change** : il ouvre un flux nommé sur une route précise, que l'abondance des villes lit. Le blé est sur l'étal parce que l'accord tient et que la route est ouverte.
- **Ce qui le rompt** : la route coupée (guerre, siège, port abîmé, bande qui pille, col fermé par l'hiver), les relations qui tombent (embargo), une mauvaise récolte chez le vendeur qui garde son grain, un meilleur offrant, un impayé. Chaque rupture est au journal avec sa cause, et l'étal se vide dans la saison.
- **Ce que le personnage en voit et peut y faire** : l'étal vide et sa raison dite par les gens ; un convoi à escorter, une bande à déloger, un blocus à forcer, une ambassade à porter, du grain à passer en fraude (V4-88) ; ces gestes pèsent par les faits de V4-220.
- **Déjà là** : l'abondance par ville et ses causes (V4-84), le prix qui suit (V4-85), l'ouverture d'un lien que ferment la guerre, le siège, un port abîmé et l'embargo (`ouvertureDuLien`, `abondance.ts`), le trafic des routes et les bandes qui le pressent (V4-214, V4-216), les édits d'un État sur une denrée (V4-87), la disette chez l'un et le grenier chez l'autre comme cause de guerre (§5.6), les nouvelles (V4-46). L'embargo n'est pas branché dans l'histoire simulée (`sim/economie.ts` : « attend les relations »), et les bandes ne vident pas encore les étals au présent : voir V4-289.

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
- [x] Le catalogue est fermé ; chaque entrée dit ce qui la fait naître, ce qu'elle change, ce qui la finit.
- [x] Une ligue marchande, une alliance de défense, un corps religieux de plusieurs États et une assemblée commune sont décrits de bout en bout.
- [x] Chaque effet porte sa source ou « choix maison ».
- [x] Un État en manque obtient une denrée contre une autre chez un voisin, l'accord a un nom, une route et une cause, et sa rupture vide l'étal (règle écrite pour un test).
- [x] Ce qui existe déjà (relation, tutelle, tribut, mariages, religions) est repris, pas doublé.
- [x] Aucune couche nouvelle ; rien de stocké qui se recalcule (règle 16).

**Dépend de.** À lire avec V4-276 (régimes, échelle, légitimité) ; peut se concevoir en même temps.

**Ce qui a été fait** (30 décembre, Fable ; le ticket reste ouvert jusqu'au oui de l'auteur).
- `specs/societes.md` §3 (règle « une seule spec » du contexte, et non une section de `specs/histoire-du-monde.md`), glossaire complété. ADR 0201 proposé. Lignes directrices dans V4-279.
- Deux objets gardés, le pacte et le corps ; quinze pactes, quatre ligues, huit corps, cinq assemblées, chacun avec ce qui le fait naître, ce qu'il change, ce qui le finit ; l'accord d'approvisionnement en sept règles ; la marque de parjure ; le tri de ce que l'auteur n'avait pas cité ; ce qu'on en voit en jeu ; quatre exemples de bout en bout et l'accord grain contre fer.
- **Sources** : aucune relue ce jour. Tous les effets sont marqués « choix maison » ; Walt, Axelrod, Keohane et Ostrom sont cités de mémoire.
- **Choix faits sans attendre** : deux objets et non un par genre ; le seuil de 0,6 remplacé par les pactes ; plafonds de 48 et 24 ; réglage `diplomatie` simple par défaut ; l'espionnage renvoyé au savoir qui se vend (V4-275), les otages aux personnes qui pèsent (V4-267).

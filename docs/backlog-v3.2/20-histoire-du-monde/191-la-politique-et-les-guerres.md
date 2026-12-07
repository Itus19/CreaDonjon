# ☑ V3.2-191 — La politique : guerres aux effets réels, révoltes, sécessions, effondrements · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Les guerres éclatent une année sur quatre-vingts par paire, sans cause et sans effet. Aucun État ne naît en cours d'histoire, aucun ne tombe.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/politique.ts` : stabilité (spec §5.6), relations entre États, alliances.
- Déclaration de guerre pondérée par le rapport de force, les rancunes, la disette, les relations, l'expansionnisme de la carte.
- Guerre jouée année par année : armées, pertes, pillage, sièges ; paix avec villes cédées, tribut, vassalité, rancune.
- Révoltes et sécessions qui fondent un État (nom tiré du peuple) ; effondrements et royaumes disparus.
- `lineages.ts` lit les vrais vaincus au lieu de les tirer (`warLosers`).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12. C'est la couche la plus délicate : la coder en trois PR (1. stabilité, relations, États du passé ; 2. guerres et paix ; 3. révoltes, sécessions, effondrements), chacune avec ses tests.

*État ajouté.* Par ville : `maitre` (indice d'État ou −1), `occupeePar` (pendant une guerre), `maitres` (mémoire, §12.2). Par État : `vivant`, `capitale`, `stabilite`, `basDepuis` (années de stabilité au plus bas), `suzerain`, `naissance`, `mort`, `causeDeMort`, `etendueMax` et son année, `capitales` successives. Par paire d'États voisins : `relation`, et la guerre en cours (`depuis`, `score`, `lassitude` de chaque camp, villes occupées). Par État : ses rancunes (`contre`, ville ou −1, poids ; le poids perd 1 % par an). Les tableaux d'États **grandissent** (sécessions) : prévoir la place, ne jamais réutiliser un indice.

*Qui existe au départ.* Aujourd'hui, seuls les États de la carte naissent, tous dans les premiers 15 % : aucun royaume ne peut avoir disparu. Nouvelle règle :
- un État de la carte est **ancien** (il existe dès le départ, dans sa capitale) avec la chance `borne(300 / âge du monde, 0,25, 1)` ; les autres naîtront plus tard, d'une sécession ou d'une colonie (ici en phase libre, ou forcés par V3.2-192) ;
- les villes qui existent au départ (V3.2-189) et que personne ne tient forment des **États du passé** : on en fonde un dans chaque plus grande ville libre, tant qu'il reste des villes libres de plus de 2 000 âmes à plus de deux liens d'une capitale ; chacun prend les villes libres plus proches de sa capitale que d'une autre. Identifiant `x-<année>-<ville>`, nom tiré de sa capitale et de sa taille (« Cité de … », « Marche de … », « Royaume de … », « Empire de … » ; libellés dans `messages/`), peuple de sa capitale.
- Le voisinage entre États se **recalcule** quand une ville change de maître (deux États sont voisins si un lien relie une ville de l'un à une ville de l'autre) : `stateNeighbors(world)`, figé sur la carte, ne sert plus qu'au présent.

*La stabilité.* Chaque année : `stabilité ← stabilité + 0,05 × (cible − stabilité)`, avec `cible = 0,7 + 0,1 si paix depuis dix ans + 0,1 × (richesse de l'État − 1) − 0,15 × part des villes en famine − 0,10 × part des villes malades − 0,2 après une défaite (pendant dix ans) − 0,03 × années de trésor négatif − 0,2 × part de la population d'un autre peuple que la capitale − 0,1 × part des villes à plus de cinq liens de la capitale − 0,1 après une usurpation`, bornée à [0, 1]. Le terme le plus lourd est gardé : c'est la cause d'une révolte ou d'une chute.

*Les relations.* Elles dérivent vers 0 de 2 % par an ; une guerre les met à −1, une paix à −0,5 ; un ennemi commun (+0,02 par an), le commerce (+0,01 par an si la frontière est ouverte), un mariage de maisons (+0,3, couche 2) les relèvent. Au-dessus de 0,6 : alliance ; l'allié entre dans la guerre avec la chance `relation`.

*La force.* Non stockée : `force = Σ pop des villes tenues × 0,02 × (0,5 + 0,5 × borne(trésor, 0, 1)) × (0,7 + 0,3 × stabilité)`, plus la moitié de celle des vassaux et des alliés entrés en guerre.

*La guerre éclate.* Pour chaque paire d'États voisins en paix, chance par an : `0,004 × f(rapport) × (1 + Σ rancunes de l'attaquant contre l'autre) × (1 + disette) × (1 − relation) × expansionnisme`, où `f(rapport) = borne(force_a / force_b, 0,5, 2)`, `disette` vaut 1 si l'attaquant a une famine et l'autre des greniers pleins, et `expansionnisme` vient de la carte (0,5 à 2 ; 1 par défaut et pour un État du passé). L'attaquant est celui pour qui le produit est le plus grand. Jamais de guerre contre son suzerain tant que la stabilité du suzerain dépasse 0,4, ni contre un allié. La cause est le facteur le plus lourd (`rapport_de_force`, `rancune` avec `because`, `disette`, `hostilite`, `expansion`).

*La guerre se joue, année par année.*
1. `avantage = force_a / (force_a + force_b) + 0,15 × gauss` ; `score ← score + (avantage − 0,5)` (positif : l'attaquant mène).
2. Pertes : chaque camp perd des gens (1 à 3 % de la population de ses villes frontalières, transmis à la couche population par `mortsDeLAnnee`), ses villes frontalières sont pillées (richesse −10 %) et poussent au départ (V3.2-189).
3. Siège : quand `|score|` dépasse 0,6, le camp qui mène prend **une** ville de l'autre, reliée à une des siennes ; parmi elles, la moins peuplée d'abord, les murailles divisant sa chance par deux, la capitale en dernier. La ville est `occupeePar` ; le score retombe de 0,3.
4. Lassitude : `+ 0,1 + pertes` par an et par camp. Un camp demande la paix quand sa lassitude dépasse `0,3 + 0,7 × stabilité`, quand son trésor est sous −1, ou après huit ans.

*La paix a des effets.* Selon le score final : sous 0,3 en valeur absolue, paix blanche (les villes occupées sont rendues) ; au-delà, le vainqueur **garde** les villes occupées (elles changent de maître : mémoire de la ville, événement « ville prise » à la date du siège, « traité » à la paix) et reçoit un tribut (une année de recette du vaincu). Si le vaincu a perdu sa capitale ou plus de la moitié de ses villes, il devient **vassal** (il suit son suzerain en guerre, lui verse 0,2 année de recette par an, et peut se révolter quand sa stabilité dépasse celle du suzerain). Rancune : poids 1 par ville perdue, 3 pour la capitale, 0,5 pour la défaite. L'événement `war_end` dit le vainqueur, le vaincu (ou personne) et les clauses : c'est lui que `lineages.ts` lit à la place de `warLosers`.

*La capitale perdue.* L'État déplace sa capitale dans sa plus grande ville restante (événement) ; s'il n'en a plus, il disparaît.

*Révoltes et sécessions.* Un **groupe** est un ensemble de villes d'un État, reliées entre elles, qui partagent une région ou un peuple premier différent de celui de la capitale, capitale exclue. Chance par an et par groupe : `0,02 × (1 − stabilité)² × (0,5 × éloignement + 0,5 × part d'un autre peuple)`, `éloignement` allant de 0 (à un lien de la capitale) à 1 (à six liens ou plus). La révolte réussit si `force du groupe × 2 > force de l'État × stabilité` (un État en guerre ne compte que la moitié de sa force). Réussie : un nouvel État (capitale : la plus grande ville du groupe ; nom et identifiant comme un État du passé ; peuple de sa capitale ; une maison fondée par la couche 2) ; si le groupe contient la capitale d'un État de la carte qui n'existe pas encore, c'est **lui** qui naît. Manquée : stabilité −0,1, rancune, 1 à 3 % de morts dans le groupe.

*L'effondrement.* Stabilité sous 0,15 dix ans de suite, ou plus de capitale : l'État se fragmente. Chaque groupe de plus de 5 000 âmes devient un État, le reste devient libre ou se donne au voisin le plus proche de même peuple. Un **royaume disparu** est gardé dans l'état : nom, naissance, mort, cause, dernière maison, capitales successives, plus grande étendue (liste des villes à son sommet).

*Les guerres de la carte* (ancres) : leurs camps doivent exister à leur date (V3.2-192 y veille) ; elles se jouent comme les autres, sauf que leur début et leur fin sont imposés.

*Pièges.* Une ville occupée compte pour son maître d'origine jusqu'à la paix (sinon les États changent de voisins au milieu d'une guerre). Un État ne peut pas mener plus de deux guerres à la fois. Pas de guerre dans les dix ans qui suivent une paix entre les deux mêmes États, sauf rancune de poids 3 ou plus. Toute boucle sur les paires ne parcourt que les paires **voisines**. Les règnes (`regnes`) et `lineages.ts` doivent accepter des États nés et morts en cours de route.

*Tests.* Ceux du ticket, plus : jamais de guerre entre États sans frontière commune ; un État dix fois plus faible n'attaque pas sans rancune ; une ville prise figure dans la mémoire de la ville avec sa date ; une paix blanche rend les villes ; un vassal suit son suzerain ; après une sécession, le nouvel État a une capitale, une maison et des voisins ; un royaume disparu garde ses dates et sa cause ; cibles de §12.8 sur dix graines.

*Aperçu.* États vivants, guerres, villes prises, sécessions, chutes, par siècle ; part du temps en guerre.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Une guerre perdue peut coûter des villes : les maîtres successifs d'une ville le montrent (test).
- [x] Un État instable peut perdre une région par sécession, et un État peut disparaître (test sur graine fixe).
- [x] La durée compte : à graine égale, 2 000 ans donnent plus de guerres, de royaumes disparus et de sécessions que 300 ans (test).

**Dépend de.** V3.2-189, V3.2-190.

**Ce qui a été fait** (trois PR, 7 décembre).

*PR 1 : stabilité, relations, États du passé.* Nouvelle couche `politique` (`sim/politique.ts`), placée avant `regnes` et `guerres`.
- `planPolitique` décide au départ : un État de la carte est ancien (présent dès l'an 0) si sa capitale existe au départ et si sa fondation tombe dans les 300 premières années (au moins 25 % d'anciens) ; sinon il naît en cours d'histoire, à la naissance de sa capitale (événement `state_birth`). Les plus grandes villes libres (plus de 2 000 âmes, à deux liens au moins de toute capitale) fondent des États du passé, nommés d'après leur taille (Cité, Marche, Royaume, Empire) ; ils prennent les villes libres plus proches d'elles que de toute autre capitale.
- `PolitiqueSim` tient en tableaux indexés : maître de chaque ville et ses maîtres successifs, relations entre États (dérive de 2 %/an vers 0, ennemi commun +0,02, commerce +0,01, −1 en guerre, −0,5 l'année d'après), dette depuis quand.
- `StateSim` gagne stabilité et cause, dates de naissance et de mort, capitales successives, plus grande étendue. La stabilité suit sa cible de 5 %/an (dette, guerres perdues, famines, taille).
- Une ville neuve rejoint son État de la carte s'il vit, sinon le maître de son plus proche voisin ; une ville en ruine devient libre.
- `Chronicle.pastStates` et la frise nomment les États du passé (« Naissance de X à Y »).
- Anteau : `politique` 82 ms (840 ms en tout). À 300 ans, 8 États de la carte sur 9 sont anciens et 25 États du passé naissent ; à 2 000 ans, 9 États du passé, 18 États vivants au présent, stabilité 0,74 à 0,84. Les guerres viennent en PR 2, les révoltes et chutes en PR 3.

*PR 2 : guerres et paix.* La couche `guerres` (`sim/guerres.ts`) remplace le tirage d'une chance sur 80.
- Déclaration par paire d'États voisins en paix (voisinage recalculé par `politique`) : `0,02 × rapport de force borné × (1 + rancunes) × (1 + disette) × (1 − relation)`, l'expansionnisme à 1 (la carte ne le donne pas encore). Cause : le facteur le plus lourd (`rapport_de_force`, `rancune` avec les paix qui l'ont fait naître, `disette`, `hostilite`). Trêve de dix ans sauf rancune de 3 ; deux guerres au plus par État ; pas contre un allié, ni contre un suzerain encore stable. Les vassaux suivent leur suzerain, les alliés (relation > 0,6) entrent avec la chance `relation` ; ils comptent pour la moitié de leur force et ne prennent pas de villes.
- Chaque année : score, pertes de 1 à 3 % et pillage de 10 % des villes frontalières (appliqués directement : la couche population a déjà passé), siège au-delà de 0,6 (reprise de ses villes d'abord, la moins peuplée ensuite, murailles ×0,5, capitale en dernier et ×0,3), lassitude.
- Paix : blanche sous 0,3 ; sinon villes gardées (`town_taken` à la date du siège, mémoire de la ville), tribut, vassalité si capitale ou plus de la moitié des villes perdues, rancunes (1, 3, 0,5), défaite qui pèse dix ans sur la stabilité. Capitale perdue : `capital_moved`. La guerre s'écrit à la paix (`war`, puis `war_end`) ; une guerre en cours au présent s'écrit sans fin. Les guerres de la carte se jouent comme les autres, fin imposée.
- `lineages.ts` lit les vaincus dans `war_end` (`warLosers`), plus de tirage.
- Écarts aux lignes directrices : base 0,02 (au lieu de 0,004) et lassitude 0,2 par an (au lieu de 0,1) pour tenir la part du temps en guerre et la durée ; un vaincu garde sa dernière ville et devient vassal au lieu de disparaître (sinon 15 royaumes disparus à 300 ans, cible 0 à 3) : les chutes viendront des effondrements (PR 3) ; une capitale tient mieux (×0,3).
- Anteau, six graines : à 300 ans, 23 à 26 % du temps en guerre, guerres de 4,3 ans, 23 à 31 % des villes ont changé de maître (cibles tenues) ; à 2 000 ans, 6 à 24 % en guerre (les premiers siècles, peu d'États se touchent), 21 à 72 % de villes changées (cible 60 à 90 : les sécessions de la PR 3 doivent aider). `politique` 104 ms + `guerres` 63 ms (budget 400 avec 192).

*PR 3 : révoltes, sécessions, effondrements* (`sim/revoltes.ts`, joué après les guerres avec la même graine).
- Groupes : villes d'un État reliées entre elles qui partagent un peuple premier autre que celui de la capitale, sinon une autre région. Révolte : `0,02 × (1 − stabilité)² × (0,5 × éloignement + 0,5 × autre peuple)`, réussie si `2 × force du groupe > force de l'État × stabilité` (moitié en guerre) ; une par État et par an. Réussie : un État (nommé comme un État du passé, `x-<année>-<ville>`), ou l'État de la carte dont le groupe tient la capitale ; relation −0,5 avec l'ancien maître. Manquée : stabilité −0,1, 1 à 3 % de morts.
- Effondrement : dix ans sous 0,15 ou plus de capitale. Les groupes de plus de 5 000 âmes deviennent des États, le reste va au voisin du même peuple ou devient libre ; `state_fall` (`effondrement`).
- Les tableaux par État grandissent (`ajouterEtat`, jamais d'indice réutilisé) ; les tableaux de travail se mettent à la taille au pas suivant.
- Un royaume disparu garde nom, dates, cause, capitales successives, villes à son sommet (`Chronicle.pastStates`). Un vassal se lève contre son suzerain quand il devient plus stable que lui.
- Écarts : les États de la carte ne s'effondrent pas et ne sont pas annexés (ils doivent exister au présent, V3.2-192) ; **annexion** d'un vieux vassal (cinquante ans, moins stable que son suzerain, 3 %/an, `state_fall` `annexion`), qui achève la conquête différée de la PR 2 ; **ralliement** d'une ville libre au maître de sa voisine la plus proche (2 %/an), sans quoi les États anciens ne se touchent pas pendant des siècles ; base de guerre ramenée à 0,015. La maison d'un État né d'une sécession reste à faire (les lignées ne suivent que les États de la carte : V3.2-194/200).
- Anteau, quatre graines : à 300 ans, 18 à 20 % du temps en guerre, guerres de 4,3 ans, 0 à 3 royaumes disparus (tenu), 24 à 41 % de villes changées (cible 10 à 30, un peu haut). À 2 000 ans, 14 à 17 % en guerre, 28 à 64 % de villes changées et 4 à 16 royaumes disparus pour 14 à 46 États au présent : **sous les cibles** (60 à 90 %, au moins autant de disparus que d'États au présent). La stabilité descend rarement sous 0,15 : la formule de cible de la §5.6 est à revoir (Fable). `politique` 137 ms + `guerres` 108 ms (budget 400 avec 192), 985 ms en tout.


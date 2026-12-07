# ☐ V3.2-192 — Tenir le présent de la carte : convergence et règlement final · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option A, choisie par l'auteur le 7 décembre : le passé est libre, mais la simulation doit aboutir exactement aux États, aux villes et aux populations de la carte, chaque écart ayant une cause écrite.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/convergence.ts` : dans les derniers 15 % de la durée (30 ans au moins), issues de guerre orientées, États du présent nés par sécession ou colonie, États absents du présent poussés vers la chute, populations tirées vers celles de la carte, guerres de la carte imposées (spec §6).
- Règlement final : traités, ralliements, indépendances datés dans les dernières années, pour ce qui reste.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §6. Le principe : la convergence ne réécrit rien, elle **penche** les couches existantes, puis règle le reste par des événements datés. Elle passe en dernier dans l'année.

*La fenêtre.* `F = max(30, 15 % de l'âge du monde)` ans avant le présent. Sa seconde moitié est la phase **stricte**. Le règlement final occupe les `R = min(10, F / 3)` dernières années.

*La mesure de l'écart.* Une fonction pure `ecartAuPresent(état, monde)` rend la liste de ce qui diffère de la carte : ville dont le maître n'est pas le bon, ville de la carte en ruine ou pas encore fondée, ville hors carte encore vivante, État de la carte absent, État hors carte vivant, capitale ailleurs, guerre non imposée encore ouverte, population différente, peuple premier différent. Elle sert aux tests (liste vide au présent), à l'aperçu (la courbe de l'écart) et à la convergence elle-même.

*Ce qui penche, pendant toute la fenêtre.*
- **La population.** Après le calcul normal de l'année : `pop ← pop + (pop de la carte − pop) / années restantes`. À la dernière année, elle tombe juste, sans événement. La capacité étant déjà 1,15 fois la population de la carte (§12.3), l'écart à combler est d'ordinaire petit.
- **Les villes de la carte** en ruine ou pas encore fondées sont (re)fondées au début de la fenêtre au plus tard (événement « fondée » ou « refondée », par la ville mère habituelle).
- **Les villes hors carte** ne se fondent plus ; leur capacité perd 8 % par an : elles se vident vers leurs voisines et finissent désertées (cause : `exode`). Celles qui vivent encore à l'entrée du règlement final sont désertées par un événement daté.
- **Les États de la carte absents** naissent dans le premier tiers de la fenêtre, à l'année où l'État qui tient leur capitale est le moins stable : par une sécession (mêmes événements que V3.2-191, le groupe étant les villes que la carte leur donne, reliées à leur capitale et tenues par le même État), ou par une proclamation si la capitale est libre. Un État de la carte qui a disparu **renaît** de la même façon (événement « restauration », nouvelle maison).
- **Les États hors carte** : leur cible de stabilité baisse de 0,02 par an de fenêtre (cumulé) ; ils ne déclarent plus de guerre en phase stricte ; à leur chute, chacune de leurs villes va à son maître de la carte s'il existe, sinon devient libre.
- **Les guerres** : la chance de déclarer est multipliée par `1 + 2 × gain`, où `gain` est la part des villes frontalières de l'adversaire que la carte donne à l'attaquant. Au siège, on prend d'abord une ville que la carte donne au preneur.
- **Les peuples** : dans chaque ville, la part du peuple de la carte gagne 3 % par an de ce qui lui manque pour être la première.

*La phase stricte : l'écart ne peut plus grandir.* Un changement de maître n'est permis que s'il donne la ville à son maître de la carte. Une sécession n'est permise que si elle fait naître un État de la carte. Aucune ville de la carte ne peut être désertée (sa population ne descend pas sous cent). C'est cette règle qui garantit que la convergence finit : le nombre de villes mal tenues ne fait que baisser.

*Le règlement final.* Ce qui reste dans `ecartAuPresent` est réglé par des événements explicites, répartis sur les `R` dernières années (rang de l'écart modulo `R`, dans l'ordre des identifiants), regroupés par paire d'États et par année :

| Écart | Événement |
|---|---|
| ville tenue par un État vivant, due à un autre État vivant | **traité** : si les deux sont en guerre, c'est la paix qui cède les villes ; sinon une cession dont le motif est tiré d'une table (dot d'un mariage, arbitrage, rachat, héritage), jamais deux fois le même motif de suite pour la même paire |
| ville libre due à un État | **ralliement** : « la ville se donne à … » |
| ville tenue, que la carte laisse libre | **indépendance** |
| État hors carte encore vivant | **chute** (ses villes réglées comme ci-dessus la même année) |
| capitale ailleurs | **transfert de la capitale** |
| guerre non imposée encore ouverte | **paix**, l'avant-dernière année au plus tard |
| vassalité que la carte ne connaît pas | fin de la vassalité, dans le traité |

Chaque événement du règlement porte la cause `reglement` et, quand il y en a une, la rancune ou la guerre qui le rend plausible (`because`). Les relations entre États, elles, glissent vers la diplomatie de la carte pendant la fenêtre et valent exactement celle-ci au présent, sans événement (la diplomatie n'est pas un fait daté) ; l'import la lit (`diplomacy` de chaque État), facultative.

*Les guerres de la carte.* Avant la date d'une guerre imposée, ses deux camps doivent exister et être voisins : la naissance des États absents se fait au plus tard deux ans avant la première guerre imposée qui les nomme, même hors fenêtre. Une guerre imposée encore ouverte au présent le reste.

*Ce que la convergence ne fait jamais.* Elle ne touche pas au passé d'avant la fenêtre. Elle ne change rien sans événement, sauf la population et les relations. Elle ne tire aucun nombre hors de sa propre graine (`history:convergence`). Sur un monde jeune (300 ans), la fenêtre fait 45 ans : il faut vérifier à l'aperçu que le règlement final ne porte pas plus d'un cinquième des changements de maître de toute l'histoire ; sinon, élargir la fenêtre plutôt que d'alourdir le règlement.

*Tests.* Ceux du ticket (dix graines, sur le monde d'essai, la petite carte et, à l'aperçu, Anteau), plus : `ecartAuPresent` est vide au présent ; en phase stricte, le nombre de villes mal tenues ne monte jamais d'une année à l'autre ; aucune ville hors carte ne vit au présent et chacune a une ruine datée ; chaque État hors carte a sa chute datée ; avec la convergence coupée (option de test), le journal d'avant la fenêtre est identique (aux naissances forcées par une guerre de la carte près) : la convergence ne décale aucun tirage des autres couches.

*Aperçu.* La courbe de l'écart (villes mal tenues, États en trop, États manquants) sur la fenêtre, et le nombre d'événements du règlement.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Pour dix graines, l'état final a exactement les États, les maîtres de villes et les capitales de la carte (test).
- [ ] La population finale de chaque ville est celle de la carte (test).
- [ ] Chaque changement de maître du règlement final est un événement daté dans le journal (test).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).

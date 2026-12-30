# ☐ V4-279 — Les pactes et les corps qui dépassent les États (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder la conception de [V4-278](278-concevoir-ce-qui-depasse-les-etats.md) : des pactes nommés entre États, des ligues qui durent, des corps qui ne sont d'aucun État et un droit commun, nés de l'histoire, avec leurs effets et leur fin.

**À faire** (détail dans les lignes directrices que V4-278 écrira ici).
- Le noyau d'abord, tests d'abord : le catalogue en données, la naissance, les effets, la fin.
- `guerres` lit les pactes à la place du seul seuil de relation ; `economie` et `monnaie` lisent les traités de commerce et les unions ; `religions` et `societe` portent les corps de plusieurs villes. Aucune couche nouvelle (V4-261).
- Le journal nomme chaque pacte, ses membres, sa cause et sa rupture.
- Au présent : ambassades, comptoirs, sauf-conduits ; les corps deviennent des factions du wiki à la découverte.
- Le banc de cohérence gagne ses mesures (pactes par siècle, durée, pactes rompus), sur dix graines d'Anteau.

**Lignes directrices** (Fable, 30 décembre, d'après `specs/societes.md` §3 et l'ADR 0201). Après V4-277 (les groupes et le régime) et le banc de V4-262.

Dans l'ordre, un commit par étape, tests d'abord :
1. **Les deux objets** (`worldgen/pactes.ts`, `worldgen/corps.ts`) : les listes fermées, les schémas Zod, les plafonds (48 et 24). Le catalogue est une table de données : condition de naissance, effet, fin.
2. **La menace** (`menaceDe(État, voisin)`) et le pacte de défense ; `guerres` lit les pactes, et le seuil de 0,6 ne vaut plus que pour les États sans pacte. C'est le premier critère ci-dessous.
3. **Ranger l'existant** : la tutelle, le tribut et le mariage d'alliance se lisent comme des pactes, sans changer leur code ni leurs nombres. Test de non-régression sur dix graines, réglage *simple*.
4. **L'accord d'approvisionnement**, d'après les sept points du §3.7, puis sa lecture dans `economie/abondance.ts` et la raison dans `prix.ts`. Dépend de V4-289 pour la pression des bandes.
5. **Les autres pactes**, un par commit, du plus lu au moins lu : `truce`, `trade`, `tolls`, `guarantee`, `non_aggression`, `offence`, `coinage`, `passage`, `waters`, `extradition`, `ransom`.
6. **La marque de parjure**, avec les rancunes.
7. **Les corps** : le passage d'une institution à un corps, puis chaque genre. Les ligues en dernier (un pacte et un corps).
8. **Le droit commun** : les cinq assemblées, et les pratiques rendues communes.
9. **Le présent** : ambassade, comptoir, maison d'ordre (des lieux, comme `lieuxDuVice.ts`), sauf-conduit, nouvelles, factions du wiki à la découverte.
10. **La convergence** (§3.13) et **le banc** : pactes par siècle, durée, pactes rompus, sur dix graines.

À ne pas faire : garder la force d'une alliance ou le nom en mots d'un pacte ; faire naître un pacte d'un tirage sans condition ; ajouter une couche ; donner à un pacte un effet sans la mention « maison » dans sa table.

**Critères d'acceptation**
- [ ] À graine fixe, deux États menacés par un troisième signent un pacte de défense, et il tombe quand la menace disparaît.
- [ ] Un accord d'approvisionnement rompu (route coupée, embargo, mauvaise récolte chez le vendeur) vide l'étal de la ville qui en dépendait, et les gens en disent la cause.
- [ ] Une ligue marchande change le commerce de ses villes et se lit en jeu dans une ville membre.
- [ ] Chaque pacte rompu a sa cause au journal et laisse une rancune.
- [ ] Le temps du pas annuel ne monte pas de plus de 5 % sur Anteau.
- [ ] Les histoires déjà simulées se relisent (champs optionnels de l'instantané).

**Dépend de.** V4-278. Attend le banc de partie V4-262, comme les autres codes du thème.

**Ce qui a été fait** (en lots, une PR chacun ; à compléter à la clôture).
- **Lot 1 : la menace et le pacte de défense** (étapes 1 à 3), derrière le réglage du monde `diplomatie` (« Les alliances », *simple* par défaut), choisi au départ ou en cours de partie. `worldgen/pactes.ts` : la menace, l'affinité, qui signe, le catalogue. `sim/diplomatie.ts`, dans le pas de la politique : un pacte naît d'un voisin plus fort et brouillé avec les deux, accueille jusqu'à six États, et finit quand l'ennemi tombe, que la menace passe, qu'un membre se soumet, ou que des signataires se battent. `guerres.ts` : qui a signé vient défendre et n'attaque plus un signataire ; un sur vingt-cinq ne vient pas, sort du pacte et laisse une rancune ; un trésor ruiné ou deux guerres déjà l'excusent. La tutelle et le mariage d'alliance se lisent comme des pactes là où ils sont déjà gardés. La frise les date, la page d'un État dit les siens et ceux qui se nouent contre lui. Au réglage simple, l'histoire est la même à l'octet près. Anteau, 2 000 ans, quatre graines : de 65 à 136 pactes signés, quarante ans de durée médiane, sans surcoût mesurable.
- **Lot 2 : l'accord d'approvisionnement** (étape 4). `worldgen/approvisionnement.ts` : le prix selon l'entente et la faim, ce que l'acheteur offre (une denrée, des pièces, une dette, sa soumission), qui refuse de vendre. `sim/approvisionnement.ts`, dans le pas de la politique et sans aucun dé : une capitale qui manque de grain, de sel, de fer ou de bois, et que les marchands ne suffisent pas à servir, cherche tous les deux ans une ville étrangère qui en a de reste, par une route ouverte de bout en bout. Chaque année le convoi part, se paie, remplit les greniers de la capitale (grain) ; il se rompt sur une guerre, un siège, un port abîmé, une bande, un embargo, une mauvaise récolte, un impayé ou une surenchère, et la parole trahie laisse une rancune. Au présent, l'étal de la capitale servie ne manque pas de la denrée ; l'accord rompu, il se vide, `prix.ts` nomme qui ne livre plus, pourquoi et où, et la bande dispersée par le personnage fait repartir le convoi. Anteau, 2 000 ans : de 400 à 1 500 accords, quatre ans de durée médiane (les guerres ferment les routes), sans surcoût mesurable.
- **Écarts du lot 2** : on regarde la capitale, pas « un tiers des villes » ; les offres « un droit » et « une alliance » attendent les pactes qu'elles donneraient ; les denrées nommées suivent les marchands ; l'hiver ne ferme pas les cols, que l'histoire annuelle ne connaît pas.
- **Lot 3 : les onze autres pactes** (étape 5). `sim/accords.ts` : la condition et la fin de chacun, une seule table de règles ; `sim/paix.ts` : ce qui se signe le jour de la paix, la trêve jurée et le rachat des captifs. Ce qu'ils changent se lit là où cela pèse : `guerres.ts` (le garant et le complice viennent, les villes prises se partagent, trahir une trêve est dix fois plus rare que d'attaquer qui n'a rien promis et laisse une rancune), `economie.ts` et `abondance.ts` (la route reste ouverte malgré les guerres des autres, le trafic monte), `prix.ts` (la taxe ne frappe pas ce qui vient du pays du traité), la monnaie, les récoltes. Anteau, 2 000 ans, deux graines : tous naissent sauf la remise des fugitifs, rare ; de 160 à 254 trêves, dont 2 à 7 trahies ; une dizaine de pactes au présent.
- **Écarts du lot 3** : un pacte lie des voisins ; la remise des fugitifs se lit au présent avec le lot du jeu ; un groupe lésé ne conteste pas encore un traité (§3.8), qui n'est pas une loi de l'État.
- **Lot 4 : le parjure et les corps** (étapes 6 et 8). *La marque de parjure* (§3.8) : ne pas venir, ne pas payer, attaquer malgré sa parole marque un État trente ans ; une année sur deux, personne ne signe avec lui ; là où son peuple tient le parjure pour puni ou impensable, la légitimité du trône tombe de 0,1 ou 0,2. *Les corps* (§3.5) : `worldgen/corps.ts` (le catalogue des neuf genres et les mots), `sim/corps.ts` (naissance, maisons, fin, tous les cinq ans), `sim/maisons.ts` (ce que les autres couches y lisent : la garde des routes, les savoirs qui s'usent moins, le crédit par-dessus les frontières, les convois armés, l'arbitrage, le sacre et l'interdit). La page d'une ville dit le corps qui y siège ou y tient une maison, la frise sa fondation et sa fin. Anteau, 2 000 ans, trois graines : les neuf genres naissent, une dizaine de corps vivent en même temps.
- **Écarts du lot 4** : une même institution ne se donne pas plus de six têtes dans un monde, sinon les écoles prennent toute la place ; une banque est une ligue de guildes née dans une ville riche ; la confrérie naît d'un sanctuaire seulement, pas d'une terre marquée ; un corps lésé par une loi conteste par ses maisons, qui sont déjà des groupes de leur ville (§2.9), pas en son nom.
- **Lot 5 : les ligues** (étape 7). `sim/ligues.ts` ; une ligue est un corps qui a des membres. *La ligue marchande* unit des villes à guilde qu'une bande presse ou qu'un trône taxe ; elle ferme ses routes, la même année, à qui occupe une de ses villes. *La ligue de défense* est un pacte à trois qui a tenu vingt ans : caisse commune, on y vient toujours, et elle survit à son ennemi ; le plus fort en fait des tutelles s'il pèse plus que tous les autres, sinon elle devient une *fédération* quand ses capitales sont d'une même foi ou d'un même peuple (péages et monnaie communs). *L'union de deux couronnes* remplace la fusion immédiate de la succession : un trône, deux pays, sans tribut ; une crise les sépare, deux règnes les fondent. La page d'un État dit les ligues dont il est. Anteau, 2 000 ans, deux graines : 23 à 27 ligues de défense, 4 fédérations, 7 à 8 unions, 1 à 7 ligues marchandes.
- **Écarts du lot 5** : le prix entre membres et les juges de la ligue se jouent au présent, avec le dernier lot ; deux royaumes que la carte garde tous les deux restent deux pays, quoi qu'ait duré leur union.
- **Écart au plan** : le catalogue ne porte que les pactes que le moteur joue ; chacun des autres s'y ajoute avec son code.

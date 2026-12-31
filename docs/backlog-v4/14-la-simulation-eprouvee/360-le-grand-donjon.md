# ☑ V4-360 — Le grand donjon : un lieu que tient une puissance, et la ville qui en vit (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Rendre possible un lieu à dizaines de niveaux, rare et né d'une cause (`specs/histoire-du-monde.md` §32.9).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. Le réglage `grand_donjon` (`aucun` par défaut) ; le choix du lieu : une mine, une ville morte ou un antre tenu par une puissance encore active.
2. Sa profondeur plafonnée par sa cause ; son repeuplement continu.
3. Ce qu'il fait à la ville voisine : la prime continue, la maison d'aventure (V4-352), les denrées qui en sortent.
4. Sa fin : la puissance vaincue.

À ne pas faire : un genre de lieu de plus ; un grand donjon sans cause au journal.

**Critères d'acceptation**
- [x] En réglage `aucun`, l'histoire est identique à celle d'aujourd'hui.
- [x] Un grand donjon a toujours une puissance active pour cause ; elle vaincue, il cesse de se repeupler.

**Dépend de.** V4-356, V4-357, V4-352. **Attend le banc V4-262.**

**Ce qui a été fait** (31 décembre). Aucune migration. Le banc V4-262 était fait.
- **L'histoire** (`sim/grandsDonjons.ts`, `sim/puissances.ts`) : au réglage voulu, la plus ancienne des puissances qui creusent (dragon, mage, seigneur des morts, fiélon ; jamais un gardien) s'y met. Aucun tirage de plus. Elle finit cinq fois plus lentement, et ne vide plus son pays : les gens viennent d'eux-mêmes.
- **Le lieu** (`history/grandDonjon.ts`) : une mine en montagne, la ville morte où elle siège, ou un antre. Son fait est la venue de la puissance, toujours dans la frise. Dix niveaux pour un mage, vingt pour un dragon ou un fiélon, trente pour un seigneur des morts, quels que soient les autres réglages. Les rangs du danger montent sur toute la profondeur ; un trésor tous les cinq niveaux ; elle est au fond, sous son nom.
- **Le temps** : un niveau vidé se repeuple en un mois. Elle vaincue ou partie, plus rien ne revient.
- **La ville voisine** : son revenu, sa maison d'aventure née et tenue, le minerai, les pierres et les remèdes au marché. Au tableau de la guilde, une affiche par niveau, un plus bas que là où le personnage est descendu, payée par la ville.
- **Sa fin en jeu** : la tuer au fond le dit au récit, et le fait `puissance_vaincue` pèse sur l'année suivante ; la ville cesse alors d'en vivre.
- **Le réglage** (`grandDonjon` : aucun, un, plusieurs) : sixième ligne de « Les donjons » ; « Profonds et sans pitié » en met un.

**Mesuré** sur Anteau, mille ans.
- À `aucun`, l'histoire et le journal sont les mêmes au caractère près (huit histoires).
- À `un`, dix histoires sur dix en ont un au présent ; à `plusieurs`, de un à trois.
- La ville qui en vit, soixante ans plus tard, comparée à la même sans lui : 3 % d'habitants et 11 % de richesse en plus ; une maison d'aventure 80 années sur cent, contre une.
- Le temps de calcul ne change pas de façon mesurable. Trente niveaux entièrement fouillés : 18 à 19 ko dans la partie (moins de 20 voulus). Un niveau se tire en 1 ms.

**À savoir.**
- Les chiffres sont des choix maison, réunis en constantes : profondeurs, durée ×5, revenu, un mois.
- Comme les puissances viennent tôt et durent, un monde au réglage `un` a un grand donjon presque tout au long de son histoire.
- Baisser le réglage en cours de partie n'en comble aucun : celui qui est là dure autant que sa puissance.
- La source de magie seule (§32.9) ne creuse pas : il faut une puissance, comme le veut le critère.
- Essayé en mémoire ; pas dans une vraie partie.

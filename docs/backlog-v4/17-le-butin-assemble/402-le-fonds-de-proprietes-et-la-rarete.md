# ☑ V4-402 — Un objet porte des propriétés tirées d'un fonds, et sa rareté s'en déduit · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Il n'existe que les 262 fiches du Manuel. Une fois le ticket fait, un fonds fermé de propriétés (enchantements et défauts) se pose sur un objet assemblé, chacune avec un poids, et la rareté se calcule.

**À faire.**
- `data/butin/proprietes.json` et son schéma (spec §5) : famille, étiquettes, intention, élément, attache, condition, poids en formule, effets en briques existantes. Un premier fonds de 60 propriétés et 9 défauts au moins, toutes jouées par le moteur.
- `rareteDe`, `capaciteEmployee`, le refus de deux propriétés d'une même famille, l'accord de la matière (spec §6).
- Le banc de calibrage : réécrire les objets magiques du SRD dans le fonds et mesurer la part dont la rareté calculée retombe sur la rareté écrite ; régler les poids.
- Signaler toute propriété qui demanderait une brique nouvelle au lieu de l'écrire en texte.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Chaque propriété du fonds a des effets que `objetAssemble` rend, et aucune n'est du texte seul (test).
- [x] Arme +1 : 3 points, peu commune ; Langue de feu : rare ; Marque du givre : très rare (test).
- [x] 80 % au moins des objets du SRD réécrits retombent sur leur rareté ; les écarts sont listés dans le ticket.
- [x] Un objet ne dépasse jamais sa capacité, sauf éveil (test de propriété sur mille tirages).

**Dépend de.** V4-401.

**Ce qui a été fait** (31 décembre 2026, sans migration).

- `data/butin/proprietes.json` : 98 propriétés et 12 défauts, lus par `src/core/butin/proprietes.ts`. Une propriété est un gabarit : ses réglages (`settings`) portent chacun leur poids, et s'écrivent dans des briques du moteur (modificateurs, botte de l'arme, sorts enclos, déclencheurs).
- `src/core/butin/rarete.ts` : `poidsDeMagie`, `rareteDe`, `capaciteEmployee`, `liensDe`. `src/core/butin/refus.ts` : `refusDeLaRecette` (même famille, mal posée, réglage inconnu, capacité dépassée).
- La fiche les joue des deux côtés : modificateurs, sorts enclos (avec la caractéristique des sorts du personnage, sinon sa meilleure caractéristique mentale), déclencheurs au début du tour et quand un ennemi tombe, botte sans maîtrise choisie, lien à partir de 6 points. Un objet lourd à l'âme compte pour deux liens. La valeur ajoute celle de sa rareté.
- **Le banc** (`data/butin/banc-srd.json`) : 105 objets du SRD réécrits, 85 sur leur rareté (81 %). Poids réglés par lui : l'armure +1/+2/+3 pèse 6/10/15 (le bouclier garde 3/6/10), la Résistance au feu 7, au froid, au tonnerre et à la force 5, une caractéristique à 19 pèse 5 ou 6. Les sorts enclos pèsent leur niveau (1 : 2, 2 : 3, 3 : 5, 4 : 6, 5 : 7) plus les charges.

**Les écarts du banc** (points comptés, rareté comptée au lieu de l'écrite).

| Objet | Compté | Écrite |
|---|---|---|
| Masse de destruction | 5, peu commune | rare |
| Défenseuse | 10, très rare | légendaire |
| Javeline de foudre | 6, rare | peu commune |
| Bouclier garde-sorts | 6, rare | très rare |
| Anneau de feuille morte | 3, peu commun | rare |
| Anneau d'invisibilité | 6, rare | légendaire |
| Scarabée de protection | 6, rare | légendaire |
| Bottes ailées | 8, rares | peu communes |
| Cape de la chauve-souris | 11, très rare | rare |
| Cape de protection | 6, rare | peu commune |
| Ceinture des nains | 13, très rare | rare |
| Gants de nage et d'escalade | 6, rares | peu communs |
| Heaume de téléportation | 11, très rare | rare |
| Baguette de paralysie | 5, peu commune | rare |
| Bâton de feu | 15, légendaire | très rare |
| Bâton d'envoûtement | 4, peu commun | rare |
| Bâton des forêts | 12, très rare | rare |
| Bâton de puissance | 27, légendaire | très rare |
| Trident de commandement des poissons | 7, rare | peu commun |
| Lanterne de révélation | 6, rare | peu commune |

Le SRD lui-même range un même pouvoir à deux raretés (voler : peu commun aux pieds, rare dans le dos ; +1 à la CA et aux sauvegardes : peu commun en cape, rare en anneau) : aucun poids ne rend les deux justes. Le banc ne contient que les objets que le fonds dit pour l'essentiel ; les consommables, les conteneurs et les pouvoirs propres n'y sont pas.

**Ce qui demanderait une brique nouvelle**, et n'est donc pas au fonds : les défauts « vouée » (n'obéit qu'à un camp), « liée à une terre » et « capricieuse » ; un état donné sur un coup hors des bottes ; un pouvoir qui répond à un coup reçu (`when_hit`) ; attaquer la personne qui le porte avec le désavantage. « Assoiffée » et « vorace » sont écrites autrement que dans la conception, avec les briques existantes (−1 à l'attaque tant que la cible n'a pas saigné ; −1 PV maximum par niveau).

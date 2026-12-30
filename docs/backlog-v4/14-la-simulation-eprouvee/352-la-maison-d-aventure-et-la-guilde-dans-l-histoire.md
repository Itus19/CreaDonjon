# ☐ V4-352 — La maison d'aventure et la guilde dans l'histoire (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Faire naître, vivre et tomber la guilde d'aventure dans l'histoire simulée, d'après la conception [V4-290](290-concevoir-la-guilde-d-aventure.md) (`specs/societes.md` §11.2 à §11.4, ADR 0215).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `adventurers_hall` ajoutée **à la fin** de `INSTITUTIONS` (l'ordre gardé ne change pas) ; sa naissance d'après les primes payées au journal, sa force, son usure.
2. Le genre de corps `adventurers_guild` par la règle des corps (V4-325 à 327 doivent être faits).
3. `statutDeLaGuilde(etat)` : table ordonnée, déduit, jamais gardé.
4. `formeDeLaMaison(ville)` : panneau, comptoir, salle.
5. Le réglage de monde `guilde`, cinq crans, `none` par défaut ; monter et baisser en cours de partie sans réécrire le passé.
6. Les causes de chute ; l'effet de la force sur la réponse `bounty`, derrière le réglage.

À ne pas faire : une couche nouvelle ; poser une guilde sans cause au journal.

**Critères d'acceptation**
- [ ] En réglage `none`, l'histoire est identique à celle d'aujourd'hui, à l'octet près.
- [ ] Chaque naissance et chaque chute a sa cause au journal.
- [ ] Dix pas d'un an donnent le même monde que dix ans d'un coup.

**Dépend de.** La maison : V4-262 (fait). La guilde de plusieurs villes : V4-279 (les corps), qui attend V4-277. Le statut par État : V4-277 (le régime). *Corrigé le 30 décembre : le ticket nommait V4-326 pour les corps, un ancien numéro.*

**Ce qui a été fait.** Le ticket avance en lots ; il reste ☐ jusqu'au second.

*Lot 1 (30 décembre, la maison d'aventure, sans migration).* Lignes 1, 4 et 5, et l'effet sur la prime.
- **Le réglage** `guilde` du monde (`worldgen/guilde.ts`, champ facultatif de `zAbstractWorld`), cinq crans. Absent, `none` ou `mercenary` : aucune maison. `regional` se comporte comme `small` tant que les corps n'existent pas ; `everywhere` demande une seule prime au lieu de deux. L'écran du réglage est dans V4-355 : rien ne l'allume d'ici là.
- **La naissance.** L'histoire simulée ne connaît pas la prime (`bounty` ne vit que dans les menaces du jeu) : une bande **chassée** des routes d'une ville en tient lieu. La seconde en vingt ans, ou une bande installée depuis dix ans, laisse un panneau une fois sur deux, une fois sur quatre là où un ordre militaire est fort. Le journal nomme la bande.
- **La vie.** Un dixième de force par bande chassée ; rien ne s'use tant qu'une bande rôde ; un vingtième de moins par décennie de paix. Elle finit par l'oubli, la misère, la conquête ou la ruine, avec sa raison.
- **Baisser le réglage** la cache sans la supprimer ; le remonter la rend.
- **En jeu** : une ville qui a sa maison répond plus volontiers à une menace par une prime ; le MJ lit si c'est un panneau, un comptoir ou une salle.
- **Mesures sur Anteau** (2 000 ans, une graine) : sans réglage, journal et état identiques à master à l'octet près. En `small`, 73 villes sur 681 ont leur maison au présent, 446 sont nées dans l'histoire ; en `everywhere`, 80. L'histoire diverge alors un peu (une ville tient quatre institutions au plus).
- **Coût** : aucune requête de plus ; un nombre par ville dans l'instantané, seulement si le réglage est allumé.

*Lot 2, à faire.* Le corps `adventurers_guild` et ses comptoirs (V4-279), `statutDeLaGuilde` et la charte retirée, la faillite et le scandale (V4-277).

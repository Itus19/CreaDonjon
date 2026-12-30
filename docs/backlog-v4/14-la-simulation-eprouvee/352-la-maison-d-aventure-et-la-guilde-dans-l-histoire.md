# ☐ V4-352 — La maison d'aventure et la guilde dans l'histoire (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Faire naître, vivre et tomber la guilde d'aventure dans l'histoire simulée, d'après la conception [V4-290](290-concevoir-la-guilde-d-aventure.md) (`specs/societes.md` §11.2 à §11.4, ADR 0209).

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

**Dépend de.** V4-326 (les corps). **Attend le banc V4-262.**

**Ce qui a été fait** (à remplir à la clôture).

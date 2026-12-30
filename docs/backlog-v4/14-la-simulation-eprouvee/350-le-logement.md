# ☐ V4-350 — Le logement : à qui sont les murs, sept toits, et qui ne paie plus (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner un toit à chacun, déduit pour les PNJ, gardé pour le personnage (`specs/societes.md` §10.4).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `landlordDe(ville)` par table ordonnée ; `TOITS` (sept).
2. `loyerDe(ville, quartier)` ; le loyer se retire du train de vie par la voie de `logementPaye`, sans la doubler.
3. `toitDe(personne)` déduit pour un PNJ, lu par `condition.ts` et par le fil de vie (V4-273).
4. Les quatre marches de qui ne paie plus ; l'arriéré est une dette de créancier `person` (V4-335).
5. Le toit et le dû du personnage, avec sa partie. **S'arrêter et demander** si cela exige un changement de schéma.
6. Le prix d'achat (quinze ans de loyer) et où rien ne se vend.

À ne pas faire : créer un délit de vagabondage (la pratique se juge déjà) ; garder le toit d'un PNJ.

**Critères d'acceptation**
- [ ] Un loyer existe par quartier, dans les bornes.
- [ ] Ne plus payer fait descendre le toit marche par marche, pour le personnage comme pour un PNJ.
- [ ] Le train de vie n'est jamais payé deux fois.

**Dépend de.** V4-349 ; V4-332, V4-328 (la résidence).

**Ce qui a été fait** (à remplir à la clôture).

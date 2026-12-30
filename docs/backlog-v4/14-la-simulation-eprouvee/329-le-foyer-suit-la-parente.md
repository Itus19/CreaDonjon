# ☐ V4-329 — Le foyer suit la parenté : conjoints, toit, héritier (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le foyer calculé (V4-238, `src/core/family/`) lit la parenté de la ville : plusieurs conjoints là où c'est l'usage et pour qui y a droit, le toit selon la résidence, l'héritier selon la règle (`specs/societes.md` §4.4, §4.8).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord.
1. `ContexteFamilial.parente`, optionnel. **Premier test : absent, `familleDe` rend le même foyer qu'avant** sur un jeu d'ancres fixé.
2. Les conjoints en plus, tirés à graine fixe, avec les identifiants `kin:<ancre>:spouse:<rang>` ; la projection reste vraie (une coépouse retrouve le même foyer). Les enfants se comptent par mère.
3. La résidence : quels parents et quels couples vivent sous le toit ; `longhouse` rend trois à cinq couples.
4. Le nom de maison selon `descent`.
5. `heritierDe` devient `heritiersDe(foyer, regle)` : un héritier, plusieurs, ou aucun ; l'adoption d'une maison sans enfant ; les enfants nés hors union selon l'usage `children`.
6. Les trois torts du §4.7 (cadet·te sans part, sort de qui survit, enfant mis à l'écart), portés par des proches calculés, pour V4-239.

À ne pas faire : matérialiser un proche (il ne devient une page qu'en entrant en jeu) ; contredire une relation écrite au wiki ; mettre en scène un mineur.

**Critères d'acceptation**
- [ ] Sans parenté, les foyers d'aujourd'hui sont inchangés (test de non-régression).
- [ ] Dans une ville `many_wives`, un foyer sur cinq au plus a plusieurs épouses, et la somme des unions respecte le nombre de femmes et d'hommes.
- [ ] Deux membres d'un même foyer, calculés séparément, décrivent le même foyer, dans chacune des quatre sociétés du §4.10.
- [ ] Le calcul reste sous 20 ms pour une ville de 5 000 âmes.

**Dépend de.** V4-328.

**Ce qui a été fait** (à remplir à la clôture).

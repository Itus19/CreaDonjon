# ☑ V4-329 — Le foyer suit la parenté : conjoints, toit, héritier (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Sans parenté, les foyers d'aujourd'hui sont inchangés (test de non-régression).
- [x] Dans une ville `many_wives`, un foyer sur cinq au plus a plusieurs épouses, et la somme des unions respecte le nombre de femmes et d'hommes.
- [x] Deux membres d'un même foyer, calculés séparément, décrivent le même foyer, dans chacune des quatre sociétés du §4.10.
- [x] Le calcul reste sous 20 ms pour une ville de 5 000 âmes.

**Dépend de.** V4-328.

**Ce qui a été fait** (30 décembre 2026).
- `family/family.ts` : `ContexteFamilial.parente`, facultatif. Absent, les foyers sont ceux d'avant, à l'octet (empreinte de 3 000 foyers relevée sur le code d'avant, gardée en test). Présent, le foyer sait qui est femme ou homme (les pronoms écrits l'emportent), tire les conjoints en plus et range les enfants par mère. Une coépouse retrouve les autres et leurs enfants (`coConjoints`, `autresEnfants`). En `many_husbands`, les époux d'une même femme sont frères : un homme partage avec les frères qu'il a.
- `family/heritage.ts` : `heritiersDe` (un héritier, plusieurs, aucun ; l'adoption d'une nièce ou d'un neveu ; les enfants nés hors union), `tortsDeFamille` (les trois torts), `toitDe` (qui vit sous le toit), `nomQuePorte` et `nommerLeProche` (le nom suit la filiation).
- Les maisons d'une ville (`houses.ts`, `links.ts`) et leurs querelles (`querelles.ts`) lisent la règle de la ville. Un huitième gabarit de maison, `part_refusee` : là où la maison se partage, on se dispute sa part et non sa tête ; il sert aussi à qui survit et dépend de l'héritier, et à l'enfant mis à l'écart.
- Le serveur ne lit les fiches pour leurs pronoms que dans une ville où la parenté vit. Aucune migration.
- Le vivier d'une ville de 5 000 personnes se calcule toujours sous 20 ms, parenté comprise (test).

**Choix maison.** Plusieurs conjoints, c'est deux neuf fois sur dix, jamais plus de quatre. Une maison noble a plusieurs unions une fois sur deux là où c'est l'usage. Une part refusée s'obtient une fois sur deux ; la légitimité de la ville aide qui la demande.

**Limites connues.** La situation intime d'une personne (V4-49) ne sait pas encore son genre : en ville, les hommes sans épouse d'une société `many_wives` ne se comptent que dans le foyer calculé sans elle ; à reprendre avec V4-331, qui joue la demande d'union. `toitDe` est prêt et testé, mais aucun écran ne le montre encore (V4-331, V4-350). La réserve d'une maison sans enfant n'adopte que dans la famille : l'« adulte de valeur » du dehors est la proposition que V4-331 fera au personnage.

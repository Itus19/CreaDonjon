# ☐ V4-343 — Seize savoirs : ce qu'ils exigent, qui les tient, qui lit (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-284](284-concevoir-le-savoir.md) : cinq savoirs de plus, les exigences des seize, qui tient chacun et qui lit (`specs/societes.md` §8.2, §8.3, ADR 0206).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. Cinq clés **à la fin** de `TRACES` (`shipwrights`, `fine_metal`, `writing`, `accounts`, `road_building`), famille `inventer`, avec leur phrase d'usage, leur effet et la crise qui les fait naître. Si une clé d'effet manque (liens de mer, liens de terre), l'ajouter à `EffetsDeTrace` et dire quelle couche la lit ; **s'arrêter et demander** si cela oblige à changer l'instantané.
2. `exigencesDe(savoir)` : une table de données ; `peutTenir(ville, savoir)`.
3. `keeperDe(ville, savoir)` et `lettres(ville)`, par tables ordonnées ; la langue savante.
4. Le réglage de monde `savoirs` (`simple` par défaut) : en `simple`, les exigences ne valent pas et rien ne change.
5. Les phrases (`src/i18n/`) : un savoir secret se dit sans se livrer.

À ne pas faire : insérer une clé au milieu de `TRACES` ; faire d'un savoir le palier d'un autre ; garder `keeper`.

**Critères d'acceptation**
- [ ] Les instantanés existants se relisent (clés ajoutées à la fin).
- [ ] En réglage `simple`, dix graines d'Anteau donnent la même histoire, à l'octet.
- [ ] Un savoir ne naît pas dans une ville qui ne réunit pas ce qu'il exige.

**Dépend de.** V4-332 (qui possède le secteur). Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).

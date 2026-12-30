# ☑ V4-343 — Seize savoirs : ce qu'ils exigent, qui les tient, qui lit (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Les instantanés existants se relisent (clés ajoutées à la fin).
- [x] En réglage `simple`, dix graines d'Anteau donnent la même histoire, à l'octet.
- [x] Un savoir ne naît pas dans une ville qui ne réunit pas ce qu'il exige.

**Dépend de.** V4-332 (qui possède le secteur). Attend le banc V4-262.

**Ce qui a été fait** (30 décembre).
- Les cinq savoirs à la fin de `TRACES` (`reponses.ts`), avec leur usage, leurs valeurs et leurs crises, ajoutés à la fin de chaque éventail : `shipwrights` (naufrage, blocus), `fine_metal` (défaite), `writing` (dette qu'on ne peut prouver, succession disputée, lue comme une révolte), `accounts` (ruine du commerce), `road_building` (famine). Quatre effets nouveaux dans `EffetsDeTrace`, sans rien changer à l'instantané (les facteurs se relisent des traces) : `mer` et `chemins` (le volume des liens, lu par `economie.ts` et `mesures.ts`), `credit` (lu par `monnaie.ts`), `oubli` (l'usure des autres savoirs, lue par `reponses.ts`). `fine_metal` porte l'effet `guerre` qui existait.
- `src/core/worldgen/savoirs.ts` : `exigencesDe` (une table), `peutTenir`, `keeperDe` (table ordonnée du §8.3, rien de gardé), `lettres`, `langueDeLEcrit`. `sim/savoirs.ts` lit ce qu'une ville réunit, seulement quand un savoir doit naître ou arriver.
- Réglage de monde `savoirs` (`simple` par défaut, `alive`), à l'écran des réglages comme le travail. En `simple`, les cinq nouveaux pèsent zéro dans le tirage, qui reste celui d'avant. En `alive`, un savoir ne naît pas, n'arrive pas d'une voisine et ne part pas avec des colons là où ce qu'il exige manque.
- Phrases : `src/i18n/savoirsFr.ts` (un savoir gardé dit qui le garde, rien de ce qu'il contient).
- Mesures : `simple` identique à l'octet sur 10 graines d'Anteau × 1000 ans ; un instantané d'avant se relit (`alignerLesReponses`) et l'histoire reprend.
- **Choix maison, à régler au banc** : les effets (0,9 à 1,1), les crises des cinq, des champs au cinquième d'une bonne terre à blé, une eau à retenir = une rivière, un commerce = deux mille âmes ou un port, le bois en place du charbon, un temple = un ordre du temple. `keeperDe` lit `people` quand le savoir est venu d'ailleurs et qu'un peuple a son quartier (la trace ne dit pas qui l'a porté). Le réglage « langues simples » n'existe pas : `langueDeLEcrit` prend un booléen. Le champ du MJ « qui tient ce savoir » sur le bloc `settlement` n'est pas fait : aucune lecture ne le demande avant V4-344 et V4-345.

# ☑ V4-341 — La dépense et la levée dans l'histoire : postes, coupes, mutineries, occupation (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que l'impôt, la dépense et la levée font au fil de l'histoire (`specs/societes.md` §7.3 à §7.6), sans couche nouvelle.

**Lignes directrices** (Fable, 30 décembre). **Mesurer d'abord** : le couloir du trésor sur dix graines d'Anteau en réglage `simple`, pour avoir le témoin. Puis, un effet par commit :
1. Dans `economie` : le coût de l'armée selon la levée (les constantes actuelles restent celles de `paid`) ; les postes financés sur le surplus dans l'ordre déduit ; les coupes quand le trésor passe sous zéro.
2. Le rendement et le tort selon le percepteur ; le tort diminué par poste rendu.
3. Dans `reponses` : une trace tenue par un poste s'éteint après dix ans sans lui, cause « faute d'argent ».
4. Dans `guerres` : le facteur de force par levée ; la maison jurée qui ne vient pas ; la levée de tous qui faiblit après deux ans.
5. Dans `politique` : la mutinerie après deux ans sans solde ; le coup de force comme issue de la contestation, avec ses trois conditions ; les entrées du consentement (§7.4).
6. Les suites : la garnison d'une ville prise, la rançon sous pacte, les réfugiés comptés dix ans.

À ne pas faire : toucher `sim/monnaie.ts` ; créer un événement de coup hors de la contestation ; laisser le trésor de `vivantes` sortir de son couloir sans le dire.

**Critères d'acceptation**
- [x] En réglage `simple`, dix graines donnent la même histoire qu'avant, à l'octet.
- [x] En `vivantes`, le trésor reste dans un couloir mesuré et écrit.
- [ ] Le pas annuel ne monte pas de plus de 3 %. **Pas tenu en entier** : le calcul des finances coûte environ 3 %, mais l'histoire entière prend 9 % de plus (1,80 s contre 1,65 s pour 600 ans d'Anteau), parce qu'elle fait vivre 15 % d'États de plus.
- [x] À graine fixe : une armée payée sans solde deux ans se mutine ; un poste coupé fait monter le grief du groupe qui le voulait.

**Dépend de.** V4-340, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026, sans migration). Réglage de monde « L'impôt et l'armée », simple par défaut, dans les réglages de la partie ; il ne change rien sans la politique vivante. Aucun chargement de plus.

- **Les règles pures** : `src/core/worldgen/depense.ts` (postes, ordre, coupes, crans du tort de l'impôt, force de la levée, mutinerie), et une loi de plus, `unpaid` (la solde due).
- **Dans l'histoire**, sans couche nouvelle : `sim/finances.ts` tient les comptes de chaque État à la place du pas de l'économie ; `sim/coffres.ts` est ce que la garde, les guerres, les classes, l'ombre et les contestations en lisent. `sim/formeLue.ts` est sorti de `contestations.ts` pour que rien ne tourne en rond.
- **Deux faits nouveaux** : la mutinerie, et l'usage perdu faute d'argent. Le coup de force est une issue de la contestation, jamais un fait à part.
- **La rançon sous pacte** existait déjà (V4-279, `paix.ts`, un quart d'année de recette) : laissée telle quelle.

**Choix maison.** Un État relit son impôt, son armée et ses postes tous les dix ans ; une épidémie met le soin devant sans attendre. Un tort fiscal léger (moins de trois dixièmes) ne met personne dans la rue. Un impôt allégé le reste quinze ans. Une ville prise porte sa garnison trente ans.

**Mesuré** sur Anteau, dix graines de 800 ans, politique vivante :

| | simple | vivantes |
|---|---|---|
| trésor médian d'une graine (années de recette) | 3,7 à 9,5 | 4,8 à 9,6 |
| cinquième centile | −2,2 à 0 | −2,0 à 0,2 |
| temps sous zéro | 4 à 18 % | 3 à 12 % |
| temps au plafond | 25 à 45 % | 26 à 46 % |

Le couloir n'a donc presque pas bougé : une levée moins chère que l'armée de métier compense les postes payés. Par graine : environ 43 mutineries, 26 coups de force, 5 usages perdus, 10 maisons de secours fermées. Toutes les assiettes, tous les percepteurs et toutes les levées apparaissent ; la rente reste rare (0,4 % des lectures).

**Défauts d'avant, trouvés et corrigés** : un État né d'une bande gardait un trésor qui n'était pas un nombre (`vice.ts`, environ une histoire sur dix) ; une bande qui fuyait avant l'an zéro cassait l'histoire (`bandes.ts`). Le premier change ces histoires-là, au réglage simple aussi : deux fichiers d'essais qui tenaient à une graine en ont pris une autre.

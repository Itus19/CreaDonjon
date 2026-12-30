# ☐ V4-341 — La dépense et la levée dans l'histoire : postes, coupes, mutineries, occupation (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] En réglage `simple`, dix graines donnent la même histoire qu'avant, à l'octet.
- [ ] En `vivantes`, le trésor reste dans un couloir mesuré et écrit ; le pas annuel ne monte pas de plus de 3 %.
- [ ] À graine fixe : une armée payée sans solde deux ans se mutine ; un poste coupé fait monter le grief du groupe qui le voulait.

**Dépend de.** V4-340, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).

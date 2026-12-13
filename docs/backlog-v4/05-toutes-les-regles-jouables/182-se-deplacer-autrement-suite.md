# ☐ V4-182 — Se déplacer autrement, suite : ce qui reste après V4-91 · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-91 (13 décembre 2026). Le personnage du solo grimpe, nage, rampe, vole et saute au bon coût sur le plan ; restent les cas que la première PR n'a pas couverts.

**À faire.**
- **L'allure à la table** : aujourd'hui la table compte ramper et l'espace des ennemis, mais grimper, nager ou voler ne se choisissent pas en posant un jeton. Il faut un geste à l'écran : **esquisses d'abord**, attendre le choix de l'auteur.
- **Le pas des PNJ au plus près** : en solo, un PNJ subit le sol difficile du lieu (moitié de sa vitesse), pas encore les zones de terrain difficile, l'espace du personnage ni le fait de ramper à terre (`terrainPourLePas` existe, il reste à le passer à `moveToward`, `stepToward` et `seekCover` dans `soloNpcTurns.ts`).
- **Être en vol** : aucun état ne dit qu'une créature est en l'air ; `tombeEnVol` attend son appelant, et la chute (V4-92) ses dégâts.
- **Le saut en hauteur** et la hauteur des meubles : le plan ne connaît pas la hauteur d'un obstacle ; un saut en longueur passe au-dessus de tout, sans le test d'Athlétisme DD 10 d'un obstacle bas.
- **L'eau sur le plan** : aucune case n'est de l'eau ; « je nage » se paie comme une nage, où qu'on soit.
- **Le Mur d'épines** (V4-181, facteur 4) : le coût du pas en solo lit le terrain difficile des zones (`sceneEn`), pas encore le `movement_cost` d'un mur.
- **L'élan** : payé (3 m), mais le personnage ne recule pas sur le plan pour le prendre.

**Critères d'acceptation**
- [ ] Un PNJ à terre dans une zone de terrain difficile parcourt le tiers de sa vitesse sur le plan (test).
- [ ] Une créature en vol jetée à terre tombe (test).
- [ ] Traverser un Mur d'épines en solo coûte quatre mètres par mètre (test).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-91, V4-92, V4-181.

**Ce qui a été fait** (à remplir à la clôture).

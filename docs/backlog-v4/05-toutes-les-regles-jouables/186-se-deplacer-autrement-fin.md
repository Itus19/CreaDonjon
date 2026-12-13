# ☐ V4-186 — Se déplacer autrement, fin : être en vol, la hauteur, l'eau, le Mur d'épines · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-182 (13 décembre 2026). Le personnage grimpe, nage, vole et saute au bon coût, en solo comme à la table ; restent les cas qui demandent une donnée que le plan n'a pas encore (la hauteur) ou une autre PR.

**À faire.**
- **Être en vol** : un état (ou une marque sur la ligne du combat) dit qu'une créature est en l'air, et à quelle hauteur ; `tombeEnVol` est appelé quand elle tombe À terre ou Neutralisée, et la chute fait ses dégâts (V4-92, `degatsDeChute`).
- **La hauteur des obstacles** : le plan ne connaît pas la hauteur d'un meuble ; un saut en longueur passe au-dessus de tout, sans le test d'Athlétisme DD 10 d'un obstacle bas.
- **L'eau sur le plan** : aucune case n'est de l'eau ; « je nage » se paie comme une nage, où qu'on soit. Piste : le pinceau du MJ (V4-161) gagne eau, paroi, vide (esquisse C de V4-182, non retenue pour l'allure mais utile ici) ; **esquisses d'abord**.
- **Le Mur d'épines** (V4-181, PR 379) : le coût du pas en solo lit le terrain difficile des zones (`sceneEn`), pas encore le `movement_cost` d'un mur.
- **Le Mur de vent** (PR 379) : `murQuiBloqueLePas` et `arretAvantLeMur` prennent un `Passant { vole?, taille?, etats? }` ; à la table, `passantDe` (combatPositions) ne passe que les états. Une fois la 379 fusionnée, y passer `vole: true` quand l'allure du pas est « vol » (V4-182), puis l'état « en vol » ci-dessus pour les PNJ qui volent.
- **L'élan** : payé (3 m), mais le personnage ne recule pas sur le plan pour le prendre.
- **Le jet d'atterrissage à la table** : aujourd'hui une ligne de journal (« Acrobaties DD 10, à terre si raté ») ; il faudrait une demande de test de compétence par la fenêtre de dés (V4-162 ne connaît que les sauvegardes : migration probable).
- **L'allure des monstres à la table** : leur mouvement n'est pas compté (seuls les PJ le sont), le sélecteur ne s'affiche donc que pour un PJ.

**Critères d'acceptation**
- [ ] Une créature en vol jetée à terre tombe et subit la chute (test).
- [ ] Traverser un Mur d'épines en solo coûte quatre mètres par mètre (test).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-182, V4-92, V4-181.

**Ce qui a été fait** (à remplir à la clôture).

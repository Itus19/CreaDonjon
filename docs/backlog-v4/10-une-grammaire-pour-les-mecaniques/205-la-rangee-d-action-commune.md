# ☑ V4-205 — La rangée d'action : un seul composant, les rangées des monstres d'abord · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une dizaine de composants refont la même rangée « Verbe ▸ », son dépliage et sa ligne de résultat. Une fois le ticket fait, un composant `RangeeDAction` porte l'anatomie du §2.2, et les rangées des monstres passent dessus.

**À faire.**
- Forme : la rangée d'action (§2.2).
- `RangeeDAction` : nom, puce de coût, bouton, contenu déplié en `children`, résultat dessous, état grisé avec raison. Il ne charge rien.
- Y passer `RangeesLancer`, `RangeeDegager`, `RangeesLegendaires`, `RangeesPaumeVibratoire`, sans changer leurs appels au serveur.
- L'apparence d'aujourd'hui fait foi : aucune différence visible voulue.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Les quatre familles de rangées rendent le même composant (test).
- [x] Aucune requête de plus au dépliage qu'aujourd'hui.
- [x] La planche « Mécaniques » montre la rangée.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (27 décembre 2026). `components/shell/initiative/RangeeDAction.tsx` porte l'anatomie du §2.2 (nom, puce, boutons, choix en `children`, résultat, grisé avec raison) ; les quatre familles passent dessus, avec les mêmes appels au serveur et les mêmes classes. La puce sert aujourd'hui à « Empoigné par » ; le coût reste dans la ligne de détail, comme avant. Le mot « Laisser » de la Paume vibratoire est resté (le §4 demande « Passer ») : aucune différence visible n'était voulue ici.

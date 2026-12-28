# ☑ V4-208 — Le plan découpé en calques, sans rien changer à l'écran · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** `PlanCombat` porte treize cents lignes et un mode par ticket. Une fois le ticket fait, il est découpé en calques (jetons, zones, murs, terrain, pièges, lumière) et un seul état dit quel outil est en cours ; l'écran ne change pas.

**À faire.**
- Forme : le geste sur le plan (§2.3), préparation.
- À faire quand les fils qui touchent encore au plan (murs, lumières) ont fusionné.
- Un état unique de l'outil en cours, à la place des props par mode ; un calque par fichier.
- Aucune différence visible ; aucune requête de plus.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Aucun fichier du plan ne dépasse 400 lignes.
- [x] Les tests du plan passent sans changement ; une capture avant et après est identique sur trois scènes.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (27 décembre 2026).
- `PlanCombat.tsx` (356 lignes au lieu de 1 365) assemble ; `components/shell/combat/plan/` porte un calque par fichier : terrain (grille, motifs, légende), pièges, zones (auras, toiles), murs (pans, brèches), pose en cours, jetons, lumière (voile, ténèbres), mesures. Les gestes, la vue, les envois et les poses sont quatre hooks à côté.
- **Un seul outil en cours** (`plan/outilDuPlan.ts`) : une prop `outil` (`zone`, `obstacles`, `piege`) remplace `zone`, `peinture` et `peintureDePiege` ; les poses que le plan tient lui-même (`mur`, `vent`, `poussee`) sont un seul état au lieu de quatre. V4-209 ajoute une branche, pas une prop.
- `lib/ui/planCombat.ts` (773 lignes) réunit maintenant six fichiers de `lib/ui/plan/` ; ses importateurs n'ont pas changé.
- **Vérifié** : même parcours joué avant et après dans un navigateur (75 étapes : table du MJ, plan de la joueuse dans le noir, poses de murs et de vent, plus les poses de zone et de téléportation) ; le HTML et les requêtes envoyées sont identiques à chaque étape, les captures aussi, au bruit de rendu près (le même entre deux passages de l'ancien code).
- Seul le fichier de tests `planCombat.test.ts` reste au-dessus de 400 lignes (468) : le critère demandait de ne pas y toucher.
- Un cas limite change, voulu par l'état unique : ouvrir la peinture pendant qu'on dirige un vent cache la consigne du vent le temps de peindre ; elle revient ensuite.
- **Vu en passant, pour V4-209** : l'aperçu de la poussée d'un mur ignore une créature qui porte elle-même une zone (une lanterne, une aura), comme avant.

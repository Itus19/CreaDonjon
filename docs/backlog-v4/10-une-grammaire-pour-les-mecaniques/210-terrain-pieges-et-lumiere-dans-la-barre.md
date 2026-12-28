# ☑ V4-210 — Terrain, pièges et lumière entrent dans la barre du plan · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, les obstacles et abris, l'eau et la hauteur, les pièges et les halos passent par la barre du plan et son mode de pose.

**À faire.**
- Forme : le geste sur le plan (§2.3).
- Les pinceaux d'obstacles et de pièges deviennent les outils « Terrain » et « Pièges » ; leurs barres propres disparaissent.
- En solo, `PlanDeLaPiece` reprend la barre en lecture (rien à poser).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Plus aucun bouton de mode hors de la barre du plan.
- [x] Une joueuse ne voit que les outils qui la concernent (règle 5 : rien d'un piège non repéré).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-209.

**Ce qui a été fait** (27 décembre 2026). Aucune esquisse : la forme et la barre viennent de V4-209.
- **« Terrain » et « Pièges » sont deux outils de la barre**, chez le MJ seul. La barre reste en place pendant la peinture : l'outil est allumé, les autres attendent, les pinceaux se déplient sur une ligne. La consigne, « 5 cases peintes · 1 effacée », « Annuler » et « Valider » sont dans le bandeau de V4-209 ; « Terminé » disparaît. « Valider » attend un changement.
- **Un seul type de peinture** (`PeintureDuPlan`, `plan/outilDuPlan.ts`) pour les deux, au lieu de deux barres (`BarresDePeinture.tsx` supprimé) ; ce qui change se compte dans `lib/ui/plan/peinture.ts` (testé).
- **Passer d'un piège à l'autre ne perd plus rien** : le brouillon garde les cases de chacun, « Valider » envoie une requête par piège changé (aucune si rien n'a changé). Un refus au milieu garde la peinture ouverte et ne renvoie que ce qui reste.
- **Pendant une peinture, aucun jeton ne bouge**, ni depuis « À poser ».
- **La lumière** : la lanterne sourde se tourne par « Zone » (V4-209) ; les halos des torches suivent leur jeton, rien à poser. La lumière générale du combat est un réglage, elle reste dans la barre du combat.
- **En solo**, `PlanDeLaPiece` porte la même barre en lecture (`plan/BarreDeVue.tsx`) au-dessus du plan, au lieu de trois boutons posés dessus.
- Règle 5 : `lib/ui/barreDuPlanRendu.test.ts` vérifie qu'une joueuse n'a ni « Terrain » ni « Pièges ».
- Aucune migration, aucune requête de plus.

# ☑ V3.2-140 — Dessiner un plan d'espace, avec repli sur un caractère · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [15-rendu-des-cartes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Un composant client en canvas 2D dessine le plan visible : sol, murs, portes, fenêtres, meubles et présents. Chaque genre connu a sa petite fonction de dessin ; **un genre sans dessin s'affiche par son caractère et ses deux couleurs**, donnés par le catalogue (ADR 0133 §3).
- La lumière et la vision de V3.2-139 se dessinent adoucies (une image basse résolution agrandie) ; dehors, la météo (ADR 0116) et l'heure se posent en calque.
- Le serveur n'envoie que les cases vues ; une case vue autrefois arrive comme souvenir, sans ses occupants (règle 5).
- Se déplacer au clic ou au clavier propose un déplacement au moteur ; le client n'en décide pas.
- Réutiliser ce qui peut l'être de `PlanCombat` ; le même composant sert ensuite au combat sur le plan (V3.2-127) et au plan de ville (V3.2-132).

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [x] Un meuble d'un genre sans dessin s'affiche par son caractère, jamais en blanc ni en erreur.
- [x] Un présent hors de vue n'est jamais envoyé au client.
- [x] Un plan de 60 × 30 cases s'anime sans à-coups sur un téléphone ; l'animation s'arrête avec « réduire les animations ». *(mesuré en navigateur sans tête ; sur un vrai téléphone : à vérifier par l'auteur)*

**Fait (6 décembre).** Noyau `planViewOf` (`src/core/rules/planView.ts`) : les cases vues (ligne de vue et lumière, ou vision dans le noir), les meubles qui les touchent, les présents dessus ; les sorties sans leur destination. `goTo` (`scenePositions.ts`) change un point proposé en place libre. Service `vueDuPlan.ts` et route `GET/POST /api/campaigns/:id/plan` (solo seulement, hors combat). Dessin `lib/plan/dessinPlan.ts`, composant `components/plan/PlanDeLaPiece.tsx`, onglet « Plan » du Monde. **Écart assumé** : le souvenir des cases vues vit dans l'onglet, le temps de la partie ouverte (il ne contient que ce que le serveur a déjà envoyé) ; le garder d'une session à l'autre demanderait de l'écrire dans la scène, à faire si l'auteur le veut. Un déplacement dans la pièce ne fait pas passer de temps.

**Dépend de.** V3.2-125, 139.

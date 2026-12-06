# ☑ V3.2-123 — Les gabarits d'espace · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Une quinzaine de gabarits écrits en données, dans le code comme les archétypes (ADR 0127) : salle commune, comptoir, cuisine, chambre, cave, atelier, boutique, entrepôt, nef, cour, écurie, rue, ruelle, place, quai.
- Chaque gabarit : plage de dimensions, mobilier probable avec ses drapeaux, sorties typiques, variantes selon la richesse de la ville (`settlement.wealth`).
- Le genre d'une pièce se déduit de son nom quand il n'est pas donné, comme `outdoorKindOf` (V3.2-121).
- Pour le rendu et la vue (ADR 0133) : chaque meuble porte un caractère et deux couleurs de repli (V3.2-140), et un drapeau « éclaire » avec sa portée en mètres (cheminée, lanterne) pour la lumière de V3.2-139.

**Sous-tâches Haiku** : recenser les noms de pièces déjà présents dans les blocs `rooms` des mondes de test.

**Critères d'acceptation**
- [x] Chaque gabarit passe le schéma de V3.2-122 et produit un plan valide pour trois graines.
- [x] Une auberge modeste et une auberge réputée donnent un mobilier différent.

**Fait (5 décembre).** Seize gabarits dans `src/core/worldgen/spaceTemplates.ts` (le comptoir est un meuble, pas un espace ; s'y ajoutent la forge et une pièce ordinaire de repli), avec leur schéma Zod `zSpaceTemplate`. Chaque meuble porte son caractère et ses deux couleurs, et une source de lumière sa portée ; le plan les recopie sur chaque meuble posé. `spaceKindOf` lit le genre dans le nom, `spaceTemplateFor` choisit le gabarit (genre donné, puis nom, puis cour dehors ou pièce ordinaire). Le tirage pose maintenant les meubles obligatoires avant les facultatifs, et essaie chaque position avant de déclarer un meuble obligatoire sans place. Sur 300 graines avec trois sorties, une seule chambre ne trouve pas la place de son lit : c'est signalé dans `unplaced`. La sous-tâche Haiku (recenser les noms de pièces des mondes de test) n'a pas servi : le genre se déduit des mots du nom.

**Dépend de.** V3.2-122.

# ☑ V3.2-50 — Un jet réussi révèle des indices · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre**

Thème : [08-fiche-pnj](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Sur un jet réussi visant un présent, le moteur choisit les facettes révélées selon la compétence et la marge (ADR 0118 §5), les écrit, et les donne au récit comme fait établi.
- Le volet Wiki de l'écran solo les affiche sans recharger toute la fiche (`docs/CABLAGE.md`).

**Fait.** `facetsRevealedByCheck` (`src/core/rules/facetReveal.ts`) : Perception (Force, objets cachés ; à 5 de marge CA et Dextérité ; à 10 les actions), Perspicacité (Sagesse, Charisme ; puis Intelligence), Investigation (bourse, objets cachés ; puis Intelligence), Médecine (PV, Constitution), Athlétisme, et les jets de caractéristique. `revealCluesFromCheck` (`src/server/services/checkClues.ts`), appelé au tour solo après le jet : cible du jet, ou le seul PNJ de la pièce ; facettes écrites pour qui a lancé, liées au tour ; une phrase « Indices découverts sur … » ajoutée aux faits de la narration ; la scène revient dans la réponse pour que le volet Wiki se relise (C5). Retour de l'auteur : un jet raté et une fouille vide disent la même chose (« Rien trouvé », sans dire s'il y avait quelque chose, sans rien inventer) ; un objet caché porte un DD secret, l'effort fait pour le cacher (`conceal_dc`, tiré à la création, 12 à 17 ; 15 par défaut), que le total doit atteindre en plus du DD affiché. Reste : une cible de combat (`participant:`), avec le combat solo (ADR 0121).

**Critères d'acceptation**
- [x] Perception réussie sur Mabelle : son couteau et sa Force apparaissent dans sa fiche, rien d'autre (`facetReveal.test.ts`, `checkClues.test.ts`).

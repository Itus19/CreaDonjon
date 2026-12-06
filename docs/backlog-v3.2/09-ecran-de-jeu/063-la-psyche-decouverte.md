# ☑ V3.2-63 — La psyché découverte · `M` · sans modèle IA · Modèle conseillé : Opus — **après V3.2-49**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Tempérament (6 pôles), Convictions (7), Aspirations, Lignes et limites, Façon de parler, Ses liens, Ce qui a changé son attitude : seulement les éléments découverts, chacun avec « comment tu le sais » au survol.
- Facettes de psyché dans la table de V3.2-49 (ADR 0120 §7).

**Critères d'acceptation**
- [x] Une aspiration cachée n'apparaît qu'après un jet de Perspicacité réussi (`psycheDecouverte.test.ts`, `checkClues.test.ts`, `facetDiscoveries.test.ts`) ; l'aveu part dans V3.2-154.

**Réalisé.** `src/core/psyche/psycheDecouverte.ts` : les facettes de psyché (`pole:<clé>`, `worldview:<clé>`, `aspiration:<id>`, `line:<rang>`, `limit:<rang>`, `speech`), acceptées par `isFacetKey` (aucune migration : le `check` de la table les admet déjà). `psycheRevealedByInsight` : un jet de Perspicacité réussi fait percevoir le trait de tempérament le plus marqué ; à 5 de marge, l'aspiration la plus forte qu'il cache ; à 10, une conviction et une ligne. La narration le reçoit comme indice (« aspire en secret à : … »). `readNpcPsycheView` (solo seulement) construit la vue : seulement les facettes découvertes, chacune avec « comment tu le sais » tiré du tour qui l'a fait découvrir (« Jet réussi : Sagesse (Perspicacité) », « Remarqué pendant le récit »), une lecture des facettes avec leur tour (`listFacetSources`). `PublicPsycheView` l'affiche sous la fiche découverte, dans le volet comme dans le wiki solo : Tempérament, Convictions, Aspirations, Lignes à ne pas franchir, Limites, Façon de parler ; la source au survol (et dite aux lecteurs d'écran).

**Écarts.** L'aveu (un PNJ qui confie une aspiration) et « Ce qui a changé son attitude » partent dans V3.2-154. « Ses liens » restent ceux que la page montre déjà par la visibilité de ses relations : pas encore de facette `link:<id>`. Un bloc de psyché lisible des joueurs reste rendu par ses propres blocs ; la vue découverte n'y ajoute que ce qui est découvert.

# ☑ V4-259 — Remplir les générateurs de MJ · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Signalé par l'auteur le 30 décembre 2026 : les générateurs (Taverne, PNJ, Noms, Échoppe, Butin, Météo) étaient vides. Ils sont remplis, dans tous les mondes, y compris un monde neuf.

**Constat.** À Faerûn comme au Banc d'essai, les 22 sections étaient restées au contenu par défaut et il n'y avait aucune table. Les tables écrites en septembre (V2-J15) sont introuvables (base, révisions, Git) ; la cause de leur disparition n'est pas connue. En solo, une section vierge pouvait aussi nommer un figurant « {resultat} ».

**Critères d'acceptation**
- [x] Chaque section des six outils rend un résultat complet, pour toutes les variantes.
- [x] Ce que le MJ a écrit l'emporte ; « Éditer les tables » ouvre des tables modifiables, pour ce monde seulement.
- [x] En solo, les figurants gardent la langue de leur ville ; la carte d'une taverne se tire même sans générateurs dans le monde.
- [x] `npm run typecheck && npm run lint` et les tests passent.

**Fait (30 décembre 2026).** Décision : [ADR 0196](../../adr/0196-le-contenu-fourni-des-generateurs.md). Aucune migration.
- **Le contenu** : `src/core/generators/contenu/`, écrit à neuf (celui de septembre n'a pas pu être retrouvé). Les objets magiques du butin viennent du SRD et renvoient à leur fiche.
- **Le branchement** : `generators.ts`, `tables.ts`, `priceListDraw.ts`. Un tirage lit la base une fois, au lieu d'une fois par table.
- **La route** « Éditer les tables » vérifie maintenant le droit d'écrire, puisqu'elle peut copier des tables.

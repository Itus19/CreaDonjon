# ☑ V3.2-48 — Équipement probable et bourse · `M` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 27 novembre ; reste à vérifier en jouant**

Thème : [08-fiche-pnj](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Bloc `inventory` tiré à graine fixe : objets probables par archétype (un couteau, un tablier, des outils), bourse selon milieu social et `settlement.wealth`, en pièces du SRD.
- Écrit en même temps que la fiche de V3.2-47, en visibilité `gm`.
- **Porté ou caché** (retour de l'auteur, 27 novembre) : chaque objet tiré dit s'il se voit (armure, arme à la ceinture, objet en main, tablier) ou non (bourse, couteau sous le tablier). Ce qui se voit est découvert d'office dès que le PNJ est vu (V3.2-53) ; le reste attend un indice (V3.2-50).

**Fait.** `src/core/rules/npcGear.ts` (objets par archétype, porté ou caché, bourse en cuivre × richesse de la ville) ; champ facultatif `concealed` des objets d'inventaire ; `giveNpcGear` (bloc « Équipement », `gm`) à l'ancrage et au rattrapage des présents.

**Critères d'acceptation**
- [x] Une aubergiste d'un bourg modeste porte quelques pièces et parfois un couteau caché ; un noble d'une ville réputée, une bourse d'or (`npcGear.test.ts`).
- [x] Un garde porte sa lance et sa chemise de mailles, visibles (`npcGear.test.ts`).
- [ ] Dans la fiche, la part visible apparaît dès que le PNJ est vu ; la bourse reste cachée (dépend de V3.2-49).

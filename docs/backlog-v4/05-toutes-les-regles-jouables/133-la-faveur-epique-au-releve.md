# ☐ V4-133 — La Faveur épique jouée et comptée au relevé, pour toutes les classes · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le relevé (`docs/couverture-srd.md`) laisse « Faveur épique » (niveau 19) non évaluée dans chaque classe rendue jouable : guerrier, roublard, magicien, barbare (23 / 24 après V4-130). L'aptitude n'a qu'un bloc de choix (`choices-2024.json`, catégorie `epic-boon`), que le relevé ne compte pas comme mécanique ; et le choix d'un don de Faveur épique n'est vérifié jouable nulle part.

**À faire.**
- **Lire d'abord** : `src/core/rules/coverage.ts` (`coverageOf`, `MECHANICAL_BLOCK_TYPES`), les dons de catégorie `epic-boon` du SRD et leur couverture.
- Décider, avec un test du noyau, qu'une aptitude dont le seul bloc est un choix est jouable quand **chaque option offerte** l'est (le don choisi porte la mécanique), et partielle sinon ; l'appliquer à la Faveur épique des douze classes.
- Rendre jouables les dons de Faveur épique du SRD qui ne le sont pas encore, ou les nommer chacun en ticket.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne la Faveur épique jouable (ou partielle, avec ses manques nommés) pour le guerrier, le roublard, le magicien et le barbare.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (fiches de dons), V4-130.

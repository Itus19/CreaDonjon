# ☑ V4-133 — La Faveur épique jouée et comptée au relevé, pour toutes les classes · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le relevé (`docs/couverture-srd.md`) laisse « Faveur épique » (niveau 19) non évaluée dans chaque classe rendue jouable : guerrier, roublard, magicien, barbare (23 / 24 après V4-130). L'aptitude n'a qu'un bloc de choix (`choices-2024.json`, catégorie `epic-boon`), que le relevé ne compte pas comme mécanique ; et le choix d'un don de Faveur épique n'est vérifié jouable nulle part.

**À faire.**
- **Lire d'abord** : `src/core/rules/coverage.ts` (`coverageOf`, `MECHANICAL_BLOCK_TYPES`), les dons de catégorie `epic-boon` du SRD et leur couverture.
- Décider, avec un test du noyau, qu'une aptitude dont le seul bloc est un choix est jouable quand **chaque option offerte** l'est (le don choisi porte la mécanique), et partielle sinon ; l'appliquer à la Faveur épique des douze classes.
- Rendre jouables les dons de Faveur épique du SRD qui ne le sont pas encore, ou les nommer chacun en ticket.

**Critères d'acceptation**
- [x] Le relevé régénéré donne la Faveur épique jouable (ou partielle, avec ses manques nommés) pour le guerrier, le roublard, le magicien et le barbare.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (fiches de dons), V4-130.

**Ce qui a été fait** (10 décembre 2026).
- **Relevé** (`coverageReport.ts`, `coverage.ts`, tests d'abord) : une aptitude dont la seule mécanique est un bloc de choix n'accordant que des dons d'une catégorie (`from.kind = "feat"`, `category`) prend l'état des dons offerts (`feat_choice`) : jouable quand chacun l'est, partielle sinon, avec les manques de chaque don nommés (`rule` = le don). Ces manques remontés ne sont pas recomptés dans « Lacunes par brique ».
- **Import** (`scripts/ingest-srd.ts`) : l'import fusionne les aptitudes de même nom et même texte (la Faveur épique du barbare et du moine devient `epic-boon`, celle du barde et du magicien `epic-boon-2`, du druide, du rôdeur et de l'ensorceleur `epic-boon-3`). La fiche fusionnée reçoit désormais le choix écrit sous la clé d'un de ses membres, et garde toutes ses classes (`classes[]`) : avant, le moine, le rôdeur, l'ensorceleur et le magicien n'avaient pas de ligne au niveau 19 dans le relevé, et la Faveur du barbare n'avait aucun choix.
- **Données** (`choices-2024.json`) : le choix d'un don de Faveur épique pour les huit classes qui ne l'avaient pas.
- **Résultat** : la Faveur épique est **partielle** dans les douze classes, parce que les sept dons de Faveur épique du SRD le sont tous ; leurs manques sont nommés au relevé et repris dans [V4-134](134-les-sept-faveurs-epiques.md).

**Après la fusion.** `npx tsx scripts/ingest-srd.ts --only=Features`, puis régénérer le relevé.

# ☑ V4-113 — Pousser, attirer, téléporter · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Dixième du classement de V4-54, environ 55 règles. Le moteur ne déplace une créature que vers une des trois zones abstraites (`move`), ou de 3 m par la botte Poussée. Onze sorts poussent ou attirent, treize téléportent (Foulée brumeuse, Porte dimensionnelle), sans compter les aptitudes (Technique de la Paume) et les dons (Faveur de déplacement dimensionnel). Une fois le ticket fait, ces déplacements ont une distance et une direction.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C11, le déplacement forcé** : l'effet `move` étendu : pousser ou attirer de X m en ligne droite, depuis la source ; ne provoque pas d'attaque d'opportunité (V4-65) ; s'arrête sur un mur. Sur un plan par les positions, sans plan par la lecture des zones. **V4-68** fait la bousculade (1,5 m) avec cette forme : une seule fonction.
- **C12, la téléportation** : soi ou une créature consentante, jusqu'à X m, vers un point vu (ou nommé : Porte dimensionnelle), échange de places. N'est pas un déplacement : pas d'attaque d'opportunité, pas de terrain.
- Exemples à faire passer en test : Technique de la Paume (pousser de 4,5 m), Foulée brumeuse, Porte dimensionnelle, Faveur de déplacement dimensionnel.

**Sous-tâches Haiku** : compter les sorts du SRD qui poussent, attirent ou téléportent.

**Critères d'acceptation**
- [x] Une créature poussée de 4,5 m recule en ligne droite et s'arrête sur un obstacle, sans attaque d'opportunité.
- [x] Foulée brumeuse place le lanceur à un point vu à 9 m au plus.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas (après la fusion : réimport des sorts, puis relevé).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. S'accorde avec V4-68 (bousculade) et V4-65 (attaque d'opportunité).

**Ce qui a été fait** (à remplir à la clôture).

*En partie, par V4-133 (PR 318, 10 décembre 2026), pour la Faveur de déplacement dimensionnel* : la téléportation de SOI vers un point vu existe. Noyau `src/core/rules/teleportation.ts` (`verifierTeleportation` : portée, espace libre à un contact des autres, vu ; `arriveeDansLaPiece` : la place choisie en solo près d'une personne ou loin des menaces, la vue coupée par les meubles comprise ; `zonesApresTeleportation` sans plan ; `lireTeleportation`, la phrase du solo) ; effet `teleport { who, range_m }` du vocabulaire commun ; à la table, le point d'arrivée se touche sur le plan (esquisse A, `PoseTeleportation`), le serveur le vérifie (lumière et sens au point, `voitLePoint`) et écrit la place sans mouvement ni attaque d'opportunité (`teleporterSurLePlan`). En solo, les murs du plan de la pièce coupent la vue (`vuDansLaPiece`). **Reste pour ce ticket** : téléporter une autre créature consentante, l'échange de places, un lieu nommé (Porte dimensionnelle), et les sorts (Foulée brumeuse passe par le lancer, pas par une activation).

*Le reste, par V4-113 (10 décembre 2026)* :
- **C11, le déplacement forcé** : l'effet `move` gagne sa forme `forced` (`metres`, `direction` `away`/`toward`, `from`, `max_size`) dans le vocabulaire commun (`triggers.ts`) ; il ne lance pas l'événement `movement` (ni attaque d'opportunité ni Lame retentissante). Une seule fonction de placement, `pousserSurLePlan`, qui s'arrête désormais aussi sur une créature dans la ligne ; à la table, la même dans un plan ouvert taillé autour de la cible (`pousserSansMurs`) ; sans plan, `zoneDeLaPoussee` lit les zones vis-à-vis du personnage (le tour, `turn.ts`) ; `tropGrandPourEtreDeplace` lit « de taille G ou moins ».
- **C12, la téléportation** : l'effet `teleport` gagne `to` (`seen` ou `described` : Porte dimensionnelle, sans vue ; arrivée occupée = échec et 4d6 de force, `issueDArriveeOccupee`), `swap_with` (échange de places, `verifierEchange`) et `companions` (`compagnonsDuVoyage`, `placesDesCompagnons`, `compagnonsNommes` : « avec Ysolde »). Téléporter une autre créature consentante : `who` vaut sa cible.
- **Sorts** : `data/srd/spell-effects-2024.json` écrit Foulée brumeuse (9 m), Porte dimensionnelle (150 m, lieu décrit, un compagnon ; elle n'inflige plus 4d6 à une cible) et Vague tonnante (repoussée de 3 m sur un échec) ; la relecture v1 → v2 (`spellForm.ts`) et le résumé (`spellCast.ts` : genre `teleport`, `push`, `teleport`) les lisent.
- **Solo** : un sort du genre `teleport` place le personnage (`teleportationParSortSolo`, la même place que la Faveur : près de qui la phrase nomme, sinon loin des menaces), compagnons compris ; une sauvegarde ratée contre un sort qui pousse repousse la cible (`pousserUnPresent`) ; sans plan, les zones reviennent à la boucle de tour (`zonesForcees`).
- **Table** (activations) : la poussée se calcule et s'écrit sur le plan (`jouerDeplacementsForces` : le MJ écrit, une joueuse reçoit la place que le MJ pose) ; l'échange de places et le lieu décrit sont vérifiés par le serveur ; la lecture des briques et le bac à sable disent les nouvelles formes ; l'éditeur de briques les garde telles quelles (V4-63).

**Limites** : à la table, Foulée brumeuse lancée depuis la fiche dépense l'emplacement sans poser le point (le jeton se déplace à la main ; la pose de l'esquisse A ne sert encore qu'aux activations) ; un PNJ qui lance Vague tonnante repousse désormais (V4-147) ; à la table, le jeton bouge d'office, ce qui sera remplacé par un message (V4-147, esquisses en attente) ; la poussée de deux présents l'un par l'autre, sans plan, ne change aucune zone (le récit la dit) ; la Technique de la Paume attend le moine complet ; le lieu décrit de Porte dimensionnelle reste dans la pièce en solo (pas de changement de lieu).


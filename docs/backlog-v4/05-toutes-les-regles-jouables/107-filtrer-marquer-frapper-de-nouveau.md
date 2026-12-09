# ☐ V4-107 — Filtrer les cibles, marquer une cible, frapper de nouveau · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Quatrième du classement de V4-54, environ 140 règles. Trois manques voisins, tous autour de « qui est visé, et combien de fois » : le filtre de cible n'existe que pour les sorts (type de créature), pas dans une activation, et ne sait dire ni « blessée », ni « de taille G ou moins », ni « sauf les créatures que vous choisissez » ; rien ne dit « la cible de votre Marque du chasseur » ; un effet qui dure ne peut pas se rejouer à chaque tour (Arme spirituelle, déplacer la marque) faute d'usages illimités. Une fois le ticket fait, ces règles s'écrivent sans champ propre.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **B3, le filtre de cible** : dans `targets` d'une activation et dans l'effet, un filtre fermé : type de créature, taille maximale, « blessée » (PV sous le maximum), « a une tête », état porté, et l'exclusion de créatures choisies d'une zone (Façonneur de sorts). Une seule fonction, que le ciblage des sorts (`targetRestriction.ts`) rejoint.
- **B5, la marque** : une condition « porte l'effet X posé par moi » dans `zCondition`, lue par les règles de la source (dégâts en plus sur la cible marquée, avantage contre elle, D10 de V4-105 pour le duel).
- **D7, frapper de nouveau** : un jeton sans limite d'usages tant que l'effet dure, payé à chaque fois par une action bonus ou l'action Magie (Arme spirituelle, Sphère de feu, Rayon de lune), et le transfert d'un effet à une autre cible (déplacer la Marque du chasseur ou le Maléfice quand la cible tombe).
- Exemples à faire passer en test : Marque du chasseur, Arme spirituelle, Proie du chasseur, Immobilisation de personne (humanoïde), Façonneur de sorts.

**Sous-tâches Haiku** : lister les fiches du SRD dont `coverage` porte `target_filter`.

**Critères d'acceptation**
- [ ] La Marque du chasseur se pose, ajoute ses dégâts à la cible marquée seulement, et se déplace quand la cible tombe.
- [ ] Arme spirituelle se rejoue à chaque tour en action bonus tant qu'elle dure.
- [ ] Immobilisation de personne refuse une cible qui n'est pas humanoïde, par le même filtre qu'une activation.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-55 (sorts) et V4-57 (sous-classes).

**Ce qui a été fait** (à remplir à la clôture).

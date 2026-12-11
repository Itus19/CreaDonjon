# ☑ V4-108 — Les zones qui durent et les effets de chaque tour · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Cinquième du classement de V4-54, environ 105 règles, parmi les sorts les plus joués : Esprits gardiens, Toile d'araignée, Mur de feu, Ténèbres, Nappe de brouillard, Rayon de lune. Aujourd'hui une zone n'existe qu'à l'instant où on la pose ; rien ne reste au sol, rien n'agit sur qui y entre ou y commence son tour, rien ne change la vue ni le terrain. Un effet qui dure ne sait pas non plus infliger des dégâts à chaque tour de son porteur (embrasement, régénération). Une fois le ticket fait, une zone qui dure est un effet posé sur un lieu, et le moteur l'applique à chaque tour.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **D5, la zone qui agit** : un effet qui dure posé sur une zone (fixe, qui suit sa source, ou qu'on déplace avec D7 de V4-107) ; à l'entrée d'une créature, au début ou à la fin de son tour dans la zone : sauvegarde, dégâts, état. Une fois par tour et par créature, comme le dit le SRD. Sur un plan, par les positions (ADR 0132) ; sans plan, par la lecture des zones que tranche V4-61.
- **D6, la zone qui change la scène** : obscurité (magique ou non), lumière, silence, brouillard (vue gênée ou nulle), terrain difficile, mur qui bloque le passage ou la vue. Lue par la perception (`perception.ts`, `planSight.ts`), les chemins (`planPaths.ts`) et le budget de déplacement.
- **D11, l'effet périodique** : dans l'effet qui dure d'une créature, des dégâts ou des soins au début ou à la fin de chacun de ses tours (embrasement de l'élémentaire, Flèche acide, Régénération).
- Exemples à faire passer en test : Esprits gardiens, Toile d'araignée, Mur de feu, Ténèbres, Élémentaire du feu.

**Sous-tâches Haiku** : compter les sorts du SRD dont le texte parle d'entrer dans la zone ou d'y commencer son tour.

**Critères d'acceptation**
- [x] Esprits gardiens blesse une créature qui entre dans la zone ou y termine son tour (le texte du SRD 5.2.1 dit « termine »), une fois par tour, et suit le lanceur.
- [x] Ténèbres empêche de voir à travers, vision dans le noir comprise ; Toile d'araignée rend le terrain difficile.
- [x] Un effet qui dure peut infliger des dégâts au début de chaque tour de son porteur.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 (zone géométrique sans plan) ; D7 de V4-107 pour déplacer une zone. Prépare V4-55 (sorts).

**Ce qui a été fait** (10 décembre 2026, ADR 0162).
- **Briques** (`effectVocabulary.ts`) : `zone` (`zZoneBrick` : forme ronde ou carrée, ancrage `bearer` ou `spell_object`, `affects`, `self`, `hits` à l'entrée, au début ou à la fin du tour, `scene`) et `periodic` (`zPeriodicBrick`) sur l'effet qui dure, figées à la pose par `effectList` (`figerZone`, `figerPeriodiques`, `substituteRefs`) et rangées dans le `payload` : aucune migration.
- **Noyau** `src/core/rules/zones.ts` : où sont les zones, qui elles touchent, coups à l'entrée (trajet échantillonné, traversée comprise), zone qui avance sur une créature, coups du début et de la fin du tour, une fois par tour (`cleDeZone`), résolution (moitié sur une réussite), scène en un point, coût d'un pas (terrain difficile), scène sur la ligne de vue ; `canSee` lit les zones (Ténèbres magiques : seules la vision véritable et la perception aveugle voient). Tests : `zonesQuiDurent.test.ts` (21).
- **Table** : `zonesLecture.ts` (lecture), `zonesALaTable.ts` (coups, sauvegardes lancées par le serveur avec les états et les règles de la cible), branchés au pas sur le plan (`combatPositions`, terrain difficile et entrées), à la bascule de tour (`advanceCombatTurnWithPcStart`), à la perception (zones de vue lues seulement si un objet de sort est posé). Test contre la vraie base : `zonesALaTable.integration.test.ts`.
- **Écran** (esquisse A choisie par l'auteur) : route `GET …/combats/:id/zones` (`zonesDuPlan.ts`, une joueuse ne reçoit que les zones dont le jeton central est dans sa vue), `PlanAvecZones` ; chaque zone peinte à sa teinte avec son nom, les Ténèbres en disque sombre par-dessus les jetons chez la joueuse. Planche `OutilsMJ` complétée.
- **Données** : Esprits gardiens, Toile d'araignée, Ténèbres (`playable-2024.json`).
- **Complété à la demande de l'auteur** (« Compléter d'abord ») :
  - créatures épargnées : `spare_chosen` sur la zone, la liste `spared` figée au lancement (la zone touche alors tout le monde sauf elles) ; à l'écran, esquisse A choisie par l'auteur : le bouton du sort ouvre la liste des créatures du combat, alliés cochés d'office, puis « Lancer » ; sur le plan, un anneau pointillé vert autour des épargnées ;
  - variante nécrotique des Esprits gardiens (`variants` de l'activation) ;
  - sortir de la Toile retire Entravé (`while_inside` sur le coup, `etatsQuiTombentEnSortant`) ;
  - la zone apparaît sur le plan dès le lancement : dans la fenêtre qui lance (événement `creadonjon:effets-poses`), et sur les autres écrans (le lancer date la ligne du lanceur, `turn_usage.once.zone_posee`, ce qui redate le combat ; plan ouvert seulement) ;
  - la zone qui prend fin lâche ses états `while_inside` chez qui est dedans (`etatsQuiTombentALaFin`, dans `expireFeatureEffects`) ;
  - se libérer : le coup porte `escape` (Toile : Force (Athlétisme) contre le DD du sort, figé), `liberationsPossibles` dit qui peut le tenter ; à la table (esquisse A choisie par l'auteur), « Se libérer de la Toile (DD 15) » parmi les actions du tour (joueuse et ligne du MJ), `POST …/combats/:id/escape-zone` (`liberationDeZone.ts`) paie l'action, lance le dé (fiche d'un PJ, bloc de stats d'un PNJ) et retire l'état.
- **Écarts** : les murs, les zones en ligne et le silence appliqué → V4-143 ; le solo attend V4-120 (un sort lancé par sa fiche) ; la Vitesse réduite de moitié se compte en terrain difficile ; un état `while_inside` ne tombe pas quand l'objet de la zone est déplacé ; l'effet périodique d'une créature (Élémentaire du feu, Troll) s'écrira avec sa fiche (V4-60).

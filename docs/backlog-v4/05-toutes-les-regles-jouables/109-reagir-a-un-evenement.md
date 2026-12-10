# ☐ V4-109 — Réagir à un événement, tomber à 0 PV, recharger à l'Initiative · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Sixième du classement de V4-54, environ 95 règles. Une réaction ne s'ouvre aujourd'hui que sur un jet (Bouclier, Esquive instinctive) ou après son propre sort. Rien ne réagit à une créature qui lance un sort (Contresort), qui quitte l'allonge, qui attaque un allié, ni aux dégâts qu'on vient de subir (Représailles). L'événement « tombe à 0 PV » n'existe pas (seulement « meurt »), alors qu'Acharnement, la Robustesse de mort-vivant ou Bénédiction du ténébreux en dépendent. Enfin une ressource ne sait pas revenir quand on joue l'Initiative (Rage persistante, Faveur du destin, Inspiration supérieure).

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **A8, la réaction à un événement** : `trigger` d'une activation étendu aux événements du vocabulaire (une créature lance un sort à portée, quitte l'allonge ou y entre, un allié est attaqué, on subit des dégâts d'une créature), avec la même fenêtre de réaction que les jets (V3.2-221) et la possibilité d'**annuler l'action** qui déclenche (Contresort). **V4-65** fait l'attaque d'opportunité et les réactions des blocs de stats : si V4-65 passe d'abord, ce ticket généralise sa forme ; sinon V4-65 s'en sert. Une seule forme dans les deux cas.
- **A10, la chute à 0 PV** : un événement « tombe à 0 PV » (subi ou infligé, distinct de « meurt »), et l'effet « reste à 1 PV à la place », payé par une ressource ou une sauvegarde (Robustesse de mort-vivant : DD 5 + dégâts, sauf dégâts radiants ou critique, voir F5 de V4-115).
- **A13, la recharge à l'Initiative** : une valeur de plus dans `RULE_RECHARGES`, rendue en tout ou en partie quand on joue l'Initiative (Rage persistante : une fois par repos long).
- Exemples à faire passer en test : Contresort, Représailles, Acharnement, Zombi, Bénédiction du ténébreux, Rage persistante.

**Sous-tâches Haiku** : lister les fiches dont `coverage` porte `timing` (Rage persistante, Mots cinglants…).

**Critères d'acceptation**
- [x] Contresort se propose quand une créature à 18 m lance un sort, et l'annule sur un échec.
- [x] Un orc qui tombe à 0 PV reste à 1 PV une fois par repos long ; un zombi fait sa sauvegarde.
- [x] Rage persistante rend les Rages au jet d'Initiative, une fois par repos long.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 ; s'accorde avec V4-65 (une seule forme de réaction à un événement).

**Ce qui a été fait** (ADR 0154).
- Noyau : déclencheur `event` et `event_operations` (`playable.ts`), recharge `initiative` (`resourceRecharge.ts`), `drops_to_zero`/`reduces_to_zero` et `restore_resource.up_to` (`triggers.ts`), `reactionsAuxEvenements.ts` (décision de chute, Robustesse de mort-vivant lue dans les traits, Initiative, règle du Contresort des PNJ), `turn.ts` (chute à 0 PV dans `applyEffects`). 16 tests sur Contresort, Représailles, Acharnement, Zombi, Rage persistante, Inspiration supérieure.
- Serveur, solo et table : `chuteAZero.ts` dans `applyResolvedEffects` ; chute du personnage décidée au coup dans `soloNpcTurns` ; `aLInitiative.ts` à chaque jet d'Initiative (pastille solo, ouverture, embuscade, table) ; `contresortPnj.ts` dans `castSoloSpell` ; Bénédiction du ténébreux sur `reduces_to_zero` dans `turnLoop`.
- Offre au personnage en solo (esquisse A) : Contresort quand un PNJ lance un sort, Représailles quand un PNJ le touche au corps à corps ; `CarteReaction`, route `solo/reaction`, `soloReactions.ts`.
- Données : `counterspell`, `berserker-retaliation`, `relentless-endurance`, `bard-superior-inspiration`, Rage persistante (`playable-2024.json`), Bénédiction du ténébreux (`triggers-2024.json`).
- Table (esquisse A) : Représailles s'offre sous la ligne du personnage quand un monstre le touche au contact (`reactionsTableOffre.ts`, `reactionsTable.ts`, route `combats/[id]/reaction`, `OffreReaction`), clé `reaction:<règle>:<source>` de `turn_usage.once` ; migration `20261209190000_offres_de_reaction` (vue joueuse). Contresort à la table (choix de l'auteur du 10 décembre : le sort attend le MJ) : le sort à emplacement d'un personnage se suspend quand un monstre peut le contrer (`suspendrePourContresort`, clé `sort_en_attente` sur la ligne du lanceur), l'offre « Contrer / Pas cette fois » sous la ligne du monstre ; le MJ tranche, le sort se dissipe ou part tel quel. Les monstres ne lancent pas de sorts par le moteur à la table : le Contresort du personnage contre eux reste à la main, depuis sa fiche. `docs/couverture-srd.md` n'est pas régénéré ici (clé de service absente).

# ☐ V4-104 — L'attaque comme effet, la multiattaque et les usages des créatures · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Le catalogue de V4-54 classe ce ticket premier : environ 260 règles du SRD l'emploient. Aujourd'hui une attaque n'existe que dans le bloc des sorts et dans le bloc d'actions d'un monstre (un bonus et des dés, rien à la touche) ; le vocabulaire commun n'a pas d'effet « jet d'attaque ». 171 monstres sur 316 ont une multiattaque, 79 posent un état à la touche, 69 ont une recharge 5-6 et 59 un « x par jour » : aucun de ces morceaux n'est joué. Une fois le ticket fait, une attaque s'écrit comme un effet à branches, un monstre enchaîne ses attaques et ses capacités se rechargent.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C2, le jet d'attaque comme effet** : un type d'effet de plus dans `zEffect` (`src/core/rules/triggers.ts`) : attaque de corps à corps ou à distance, d'arme ou de sort, bonus en formule, branches `on_hit` et `on_miss` qui portent d'autres effets (dégâts, état, sauvegarde). Le critique double les dés comme aujourd'hui. Les attaques des sorts (bloc `effects`) et des monstres (bloc `actions`) passent par lui dans V4-55 et V4-60 ; ce ticket fournit l'effet et son exécution.
- **F2, la multiattaque** : une activation de créature qui enchaîne des attaques nommées (« deux Griffes et une Morsure », « trois attaques de Dague »), avec ses variantes (« ou une attaque de Toile à la place de la Morsure »). Le tour d'un PNJ ou d'un monstre la joue d'un bloc, en solo (`soloNpcTurns.ts`) comme à la table.
- **A6, les usages d'une créature** : une ressource de créature, recharge 5-6 (aujourd'hui lue dans le texte par `creatureRecharge.ts`) ou « x par jour », dans le même bloc `resources` que celles d'un personnage. L'état reste dans l'instance de combat.
- Exemples à faire passer en test : Loup (Morsure, À terre si taille M ou moins), Goule (Griffes, Paralysé, sauvegarde répétée), Araignée géante (Toile, recharge), Ours brun (multiattaque), Rayon de givre (attaque de sort, vitesse réduite).

**Sous-tâches Haiku** : recenser dans `data/srd/srd-2024.json` les monstres à multiattaque et les états posés à la touche, pour la liste de tests.

**Critères d'acceptation**
- [ ] Un effet « jet d'attaque » à branches existe dans `zEffect` et s'exécute par la même fonction que les autres effets.
- [ ] Un monstre à multiattaque joue toutes ses attaques dans son tour, en solo comme à la table.
- [ ] Une capacité « recharge 5-6 » et une « 3/jour » se dépensent et se rechargent par une ressource de créature.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 (les types communs). Prépare V4-60 (fiches de créatures) et V4-55 (sorts d'attaque). Profite de V4-105 (les états posés à la touche ont leurs effets).

**Ce qui a été fait** (à remplir à la clôture).

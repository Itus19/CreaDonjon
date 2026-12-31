# ☑ V5-46 — Les créatures apprennent, naissent quelque part et se découvrent · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, l'âge rend une créature plus forte, le lieu décide de ce qui y naît, et la rencontre crée sa page.

**À faire.**
- Les heures d'une créature d'après son âge, par la règle de tous (§9).
- Quel assemblage naît où : la faune du biome, les menaces, les terres marquées.
- La page de wiki à la découverte ; ce qu'un Savoir au palier 5 révèle de ses faiblesses. Esquisses si la fiche change.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un dragon de 800 ans souffle plus fort que le bloc de base (test).
- [x] Une terre maudite ne fait jamais naître un gabarit « sacré » (test).

**Dépend de.** V5-44.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- **L'âge** (`src/core/rules/ageDeCreature.ts`) : le bloc du bestiaire vaut pour l'âge adulte de son espèce ; les années de plus donnent des heures, puis des niveaux, par la règle de tous (`pratique.ts`). Un dragon rouge adulte de 800 ans a trois niveaux de plus : +17 à l'attaque, DD 24, un souffle de 25d6 au lieu de 17d6. Le corps d'une bête cesse d'apprendre passé 70 % de sa vie. L'âge est une pièce de la recette (`adult-red-dragon--age-800`), et la fiche gagne le trait « Grand âge ».
- **Quoi naît où** (`src/core/nature/naissance.ts`, `terreDuSite.ts`) : chaque gabarit et chaque trait dit sur sa fiche où il naît souvent, seulement, ou jamais (`born` du bloc `creature_template`) : teinte de la magie, terre maudite ou sacrée, climat, profondeurs, menace.
- **En jeu** (`services/naissanceDesCreatures.ts`, appelé par `faireSurgirLaRencontre`) : la route, la nuit au bord du chemin, les menaces, les lieux d'aventure et les donjons. Une rencontre sur sept environ en terre ordinaire, jusqu'à sept sur dix là où la magie est forte *(à régler)*. Elle ne coûte jamais plus de PX que la rencontre tirée : la meute perd des loups, ou une bête plus faible prend la tête. La puissance au fond d'un grand donjon porte l'âge que l'histoire lui donne ; au réglage de danger « du monde », elle dépasse la mesure de qui entre.
- **Sa page** naît à la rencontre avec sa fiche (réservée au MJ) et un texte public, « Ce qu'on en voit », tiré de ses pièces ; le récit le reçoit aussi.
- **Le savoir** : au palier 5 d'Arcanes, d'Histoire, de Nature ou de Religion, un test réussi sur la créature dit ses résistances, immunités et vulnérabilités (facette `defenses`), en solo comme par l'action Étude à la table.
- **Comblé au passage** : une créature du bestiaire arrivée en jeu perdait ses résistances et ses immunités ; elles la suivent maintenant, dans toutes les parties solo, avec ou sans classes.
- Essai sur les vraies fiches : 8 540 rencontres dans sept terres, aucune au-dessus du budget, aucun gabarit sacré en terre maudite. L'essai montrait trop de bêtes affamées en terre gelée : la préférence du lieu est passée de six à quatre fois après coup, sans refaire l'essai.

**Limites**
- Seul le premier de la rencontre est assemblé ; ses semblables restent des bêtes ordinaires.
- Les brigands et les gens ne prennent ni gabarit ni âge : leur force vient de leur métier (V5-47).
- Le gibier que l'on traque reste celui de la contrée, sans gabarit.
- À la table, la vue d'une joueuse passe par une fonction de la base (`npc_player_view`) qui ne connaît pas encore les défenses reconnues ; le journal de combat les dit.
- Pas essayé contre la vraie base, ni dans une vraie partie.

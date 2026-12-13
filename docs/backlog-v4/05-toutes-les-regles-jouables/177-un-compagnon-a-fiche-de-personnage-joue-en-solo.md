# ☐ V4-177 — Un compagnon bâti comme un personnage joue son tour en solo · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de V4-171 (13 décembre 2026). En solo, le moteur ne joue que les PNJ à bloc de stats et les créatures convoquées : un compagnon bâti avec une fiche de personnage (classe, niveaux) passe son tour sans rien faire (`soloNpcTurns.ts`, « pas encore joué par le moteur »). Un clerc compagnon ne lance donc ni soin, ni sort mineur, ni Renvoi des morts-vivants, et c'est vrai de toutes les classes. Une fois le ticket fait, un tel compagnon joue un tour simple et lisible avec sa fiche, comme un PNJ à bloc de stats.

**À faire.**
- Lire la fiche du compagnon par `characterSheet()` (attaques d'arme, sorts préparés et emplacements, aptitudes à activer), sans rien stocker de dérivé (règle 16).
- Un tour fermé et déterministe : attaquer l'ennemi choisi comme un PNJ, soigner un allié en péril (sort de soin ou aptitude à réserve), sinon Esquiver ; emplacements et usages dépensés sur sa ligne.
- Réutiliser l'exécuteur unique des sorts (`castSpell`) et des aptitudes (`planActivation`), sans chemin propre au solo.
- Le moral et le but de combat restent ceux des PNJ (ADR 0121 et suivants).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un compagnon clerc à fiche de personnage soigne un allié en péril, sinon frappe ou lance un sort sur un ennemi (test).
- [x] Un compagnon guerrier à fiche attaque avec son arme et son bonus d'attaque calculé (test).
- [x] Sans rien de jouable, il Esquive, et le journal le dit (le chemin des PNJ sans attaque, inchangé).

**Dépend de.** V4-171.

**Ce qui a été fait** (13 décembre 2026, sans migration)
- `src/core/rules/compagnonAFiche.ts` : `profilDuCompagnon` traduit la fiche dérivée dans la forme du tour des PNJ. Ce qu'il en tire :
  - une fiche allégée : caractéristiques, sauvegardes, Médecine, CA, PV, vitesse et taille. Le niveau est porté comme FP, pour que la maîtrise soit la sienne ;
  - une attaque par arme équipée, avec la caractéristique, la maîtrise et les bonus des règles du personnage ; sans arme, la frappe à mains nues ;
  - une multiattaque, d'après Attaque supplémentaire ;
  - une incantation : DD et bonus de la fiche, sorts mineurs à volonté. Les emplacements se comptent par niveau (`emplacement:<n>`, `emplacement:pacte`), et chaque sort de niveau prend le plus petit emplacement qui reste, donc un niveau au-dessus quand les petits sont épuisés ;
  - ses activations de soin (`activationsDeSoin` : Second souffle, Survivance, la variante « Soin » de l'Étincelle divine) ;
  - ses activations offensives (`activationsOffensives` : Renvoi des morts-vivants, Étincelle divine nécrotique ou radiante) et celles qui donnent une action (`activationsDeRelance` : Fougue) ;
  - les dés de bonus de sa fiche : au jet d'attaque (Bénédiction, champ `attackDice` de l'attaque d'un PNJ, lancé avec le d20) et aux dégâts, de leur type (Marque du chasseur, 1d6 de force contre la proie marquée, d'après les faits du jet).

  `emplacementsDuPassage` calcule ce qui reste à partir de l'état de jeu de la fiche et de la ligne. Tests : `compagnonAFiche.test.ts`.
- `src/server/services/compagnonsAFiche.ts` : il trouve les entités du passage qui n'ont pas de fiche allégée mais ont un bloc `character`, puis lit le contexte de leur fiche, leur grimoire et leur état de jeu. Les effets que porte leur ligne de combat (une Bénédiction reçue en combat) s'ajoutent à leur fiche.
- `soloNpcTurns.ts` :
  - le profil remplit les mêmes tables que la fiche allégée ;
  - les composantes sont vérifiées comme pour un PNJ (une focalisation tenue en main, le sac) ;
  - un sort de soin en action (Soins) va à l'allié le plus mal en point, même tombé à 0 PV, et cela vaut aussi pour les PNJ à bloc de stats ;
  - les activations de soin de la fiche se jouent par `activateFeature`, sur soi en péril ou sur les alliés en péril : les usages se dépensent sur la fiche, sans budget du tour ;
  - une aptitude offensive se joue par `activateFeature`, après les soins et avant les sorts : le Renvoi seulement si un mort-vivant ennemi est debout, l'Étincelle sur la cible du tour, avec la variante de dégâts qu'elle ne réduit pas (une immunité l'écarte, une résistance la fait passer après) ;
  - une zone sans filtre de créature (un souffle) : sur le plan, le moteur essaie de la viser vers chaque ennemi et garde l'angle qui en prend le plus sans aucun allié (`meilleureVisee`) ; sans plan, elle va vers la cible du tour, comme le souffle d'un PNJ (`areaTargetsInScene`). Elle ne part jamais sur un allié ;
  - une ressource qu'un soin de la fiche dépense aussi (le Conduit divin de l'Étincelle) n'est pas prise pour blesser tant qu'il n'en reste pas plus d'une par allié debout à ses côtés, le personnage compris (`garderPourSoigner`, `reserveDeSoin`) ;
  - Fougue : son action faite, sort ou attaque, il en reprend une. Elle lance un sort s'il vaut mieux que son arme (le sort du tour est désormais une fonction, `sortDeLAction`, jouée pour l'une et l'autre action), sinon il attaque la même cible si elle tient, sinon un ennemi à portée ;
  - contre une cible qu'il a marquée, son attaque est refaite avec les faits du jet (une lecture des effets du combat, seulement si sa fiche a une règle qui lit les marques) ;
  - à la fin du passage, les emplacements dépensés sont recopiés dans l'état de jeu de la fiche.

  Tests : `soloNpcTurnsCompagnon.test.ts`.

**Limites**
- Sur le plan, les angles essayés sont ceux des ennemis eux-mêmes : un angle entre deux ennemis, qui les prendrait tous les deux, n'est pas cherché.

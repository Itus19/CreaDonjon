# 0151 — Le tour du personnage solo, en combat, est une suite de gestes

**Date :** 2026-12-09
**Statut :** proposée (V4-64). Amende l'ADR 0121 (« en combat, une phrase est un tour, les PNJ jouent ensuite ») et prolonge l'ADR 0076 (le budget de la table) au solo.

## Contexte

L'inventaire V4-30 (`docs/audit/2026-12-09-inventaire-regles-jouables.md` §3) : en solo, une phrase est un tour entier. `playTurn` remettait le budget de scène à neuf à chaque phrase (`startTurn`), puis faisait jouer les PNJ (`jouerTourDesPnj`). Un guerrier de niveau 5 n'attaquait qu'une fois, l'attaque en plus d'une arme Légère coûtait un tour, une action et une action bonus ne tenaient pas dans le même tour.

Deux budgets coexistaient : `scene.budgets` (`actionBudget.ts`, V3-A3) pour le solo, `turn_usage.budget` (`turnBudget.ts`, ADR 0076) pour la table, sur la ligne de combat du participant. Le second sait l'action Attaque, `attacksPerAction`, l'attaque Légère, les actions accordées (Sursaut d'action) et le mouvement. Et le solo s'en servait déjà sans le dire : les mètres de « je rejoins le garde » (`pasDuPjEnCombat`) et les boutons de la fiche (`activateFeature`) écrivaient `turn_usage.budget` de la ligne du personnage.

## Options

**La fin du tour.**
- A — Fin explicite seulement (« je finis mon tour », bouton) : sûr, mais un guerrier de niveau 1 devrait le dire après chaque coup.
- B — Fin automatique seulement, quand plus rien d'utile ne reste : un tour fait d'un déplacement ou d'une parole ne finirait jamais.
- C — Les deux. **Retenu.**

**Le budget.**
- A — Garder `scene.budgets` et lui apprendre l'action Attaque : un second compteur qui recopie le premier.
- B — Ranger un `TurnBudget` dans la scène : la scène est déjà écrite à chaque tour et « Annuler ce tour » la restaure, mais la fiche et le plan dépensent ailleurs.
- C — Le budget de la table, `turn_usage.budget` de la ligne du personnage, que les boutons de la fiche et le déplacement dépensent déjà. **Retenu.**

## Décision

1. **En combat**, chaque phrase du personnage est un **geste** de son tour. Il se paie sur `turn_usage.budget` de sa ligne, par les fonctions de la table (`spendTurnBudget`, `spendLightExtraAttack`), via `tourSolo.ts` (`depenserGeste`) : une attaque d'arme ouvre ou consomme l'action Attaque (l'attaque en plus d'une arme Légère se paie en action bonus) ; un sort paie l'action Magie, l'action bonus ou la réaction de sa fiche ; un test paie l'action, une réussite sans jet aussi ; une phrase libre, un jet de sauvegarde, un échange ne coûtent rien. Le budget compte les gestes joués (`gestures`, champ facultatif que la table ignore).
2. **La date du tour** est celle de la table (`ownTurnStamp`). En solo, `turn_index` ne bouge pas et le round avance à la fin du tour des PNJ : la date change donc à chaque tour du personnage, sans écriture de plus.
3. **Le tour finit** (`tourDuPjFini`) sur « je finis mon tour » (« je termine », « je passe », « j'attends », la phrase entière), quand le personnage est à terre (son tour est le jet contre la mort), quand plus aucun adversaire n'est debout, ou quand l'action est dépensée et qu'aucune action bonus utile ne reste. Une action bonus est utile si elle reste et que le personnage connaît une option : l'attaque en plus avec deux armes Légères en main, une action faisable en action bonus (Ruse), une aptitude ou un sort dont l'activation coûte l'action bonus. Ces options ne se lisent qu'à ce moment-là. Le mouvement restant ne retient pas le tour.
4. Tant que le tour continue, les PNJ ne jouent pas ; l'écran montre ce qui reste au-dessus de la barre (bandeau du tour, esquisse A choisie par l'auteur), avec « Finir le tour » qui joue la phrase « je finis mon tour ». Le compte se lit avec le fil (`GET …/fil?pj=`). Rien de tout cela n'entre dans les indices de la narration. À sa fin, `jouerTourDesPnj` comme avant.
5. **Jamais bloquant** (ADR 0029) : un geste hors budget se joue, avec une ligne « hors budget ».
6. **Hors combat, rien ne change** : une phrase est un tour, `scene.budgets` le compte. En combat, `scene.budgets` ne garde que la réaction du personnage et ne repart neuf qu'avec un tour neuf.
7. **« Annuler ce tour » rend tout le tour.** Le premier geste relève `turn_usage` de la ligne (`undo_before.turn_usage`) ; les suivants portent `suite_du_tour` et n'ouvrent pas de tour à annuler (`turnUndo.ts`), ni de ligne du tour dans le fil (`turnSummary.ts`). Une activation de la fiche dépense le budget sans compter de geste ni se journaliser comme un tour : elle reste hors de l'annulation, comme avant.

## Conséquences

- Attaque supplémentaire, attaque Légère, action plus action bonus, Sursaut d'action et « je m'approche et je frappe » tiennent dans un tour solo. Prérequis de V4-65 à V4-67 et de toute classe complète (V4-70).
- Coût (`docs/QUOTAS.md`) : en combat, un geste lit le combat et ses lignes deux fois (relevé au journal, dépense) et écrit la ligne du personnage une fois ; les options en action bonus (une lecture groupée des blocs d'aptitudes, une des sorts) seulement quand l'action est dépensée et l'action bonus pas ; une lecture de l'état de jeu pour une phrase libre.
- Un bouton de la fiche joué en dernier (Second souffle après l'attaque) ne fait pas jouer les PNJ : la phrase suivante, ou « je finis mon tour », le fait.
- Un adversaire en fuite ou qui s'est rendu compte encore comme debout : « je finis mon tour » reste possible.

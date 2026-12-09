# ☑ V4-64 — Le tour du personnage en solo, en plusieurs gestes : action, action bonus, déplacement, Attaque supplémentaire · `L` · sans modèle IA · Modèle conseillé : Opus (moteur du tour, ADR ; écran délégué à Sonnet après esquisses)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (`docs/audit/2026-12-09-inventaire-regles-jouables.md` §3) a trouvé le trou principal : en solo, **une phrase est un tour entier**. `playTurn` (`src/server/services/turnLoop.ts`) ouvre un tour neuf à chaque phrase (`startTurn`) et fait jouer les PNJ juste après (`jouerTourDesPnj`). Un guerrier de niveau 5 n'attaque qu'une fois, un roublard ne peut pas attaquer puis se désengager, l'attaque en plus de l'arme Légère coûte un tour. Une fois le ticket fait, un tour du personnage en combat contient une action, une action bonus, son déplacement et ses attaques supplémentaires, et les PNJ ne jouent qu'à la fin de ce tour.

**À faire.**
- **ADR** : le tour solo en combat devient une suite de gestes jusqu'à la fin du tour. Options à peser : fin explicite (« je finis mon tour », bouton) ; fin automatique quand le budget n'a plus rien d'utile ; les deux. Un geste hors combat reste un tour, comme aujourd'hui.
- **Un seul budget** : le solo compte dans `scene.budgets` (`actionBudget.ts`, V3-A3), la table dans `turn_usage.budget` (`turnBudget.ts`, ADR 0076), qui sait l'action Attaque, `attacksPerAction`, l'attaque Légère et les mouvements accordés. Le solo doit profiter du second (ou les deux se fondre) ; dire lequel dans l'ADR.
- **Attaque supplémentaire** : la première attaque ouvre l'action Attaque, les suivantes la consomment, chacune avec ses dégâts, sans faire jouer les PNJ entre elles.
- **Action bonus dans le même tour** : attaque en plus (Légère), Second souffle, Fougue (une action de plus), et toute activation `cost.action = "bonus"` (`featureActivation.ts`).
- **Déplacement dans le tour** : « je m'approche et je frappe » paie le déplacement et l'action ; dépassement signalé, jamais bloqué (ADR 0029).
- **Annuler ce tour** (`turnUndo.ts`) annule le tour entier, tous ses gestes.
- **Écran** : ce qui reste du tour (action, action bonus, mètres, attaques) et la fin du tour. Esquisses d'abord, choix de l'auteur, puis `dev-sonnet`.

**Critères d'acceptation**
- [x] Un guerrier de niveau 5 attaque deux fois dans le même tour, les PNJ jouent après la seconde.
- [x] Une attaque puis une attaque en plus (Légère) se font dans le même tour.
- [x] Une activation en action bonus et une action se font dans le même tour ; une seconde action est signalée hors budget.
- [x] Un geste hors combat reste un tour, comme avant.
- [x] Annuler ce tour rend tout le tour.
- [x] Tests du noyau d'abord ; `turnLoop.contexteUnique.test.ts` et `turnIntent.noAi.test.ts` passent.

**Dépend de.** Rien. Prérequis de V4-65 à V4-67 et de toute classe complète en solo.

**Ce qui a été fait.**
- Moteur (ADR 0151) : en combat, chaque phrase est un geste payé sur `turn_usage.budget` de la ligne du personnage (le budget de la table, que les boutons de la fiche et le déplacement dépensaient déjà) ; `src/core/rules/tourSolo.ts` (coût d'un geste, fin du tour, ce qui reste, « je finis mon tour »). Le tour finit sur demande, à terre, sans adversaire debout, ou quand l'action est dépensée sans action bonus utile ; les PNJ jouent alors. Tant qu'il continue, une ligne du fil dit ce qui reste.
- « Annuler ce tour » : le premier geste relève `turn_usage` ; les suivants portent `suite_du_tour` (`turnUndo.ts`, `turnSummary.ts`).
- Le volet Combat lit l'action et l'action bonus sur ce budget (même affichage).
- Écran (esquisse A, choix de l'auteur du 9 décembre) : `components/solo/BandeauDuTour.tsx`, au-dessus de la barre, en combat : Action, attaques restantes, Action bonus, mètres (barrées une fois dépensées) et « Finir le tour », qui joue la phrase « je finis mon tour ». Le compte vient de `GET …/fil?pj=` (deux lectures, en combat seulement) ; la vitesse, de la barre d'intention. Planche Solo, section `barre-intention`.
- Tests : `tourSolo.test.ts`, `turnLoop.gestes.test.ts`, ajouts à `turnUndo.test.ts` (noyau et service) et `turnSummary.test.ts`.
- À vérifier par l'auteur : un combat solo d'un guerrier de niveau 5 à l'écran (ligne ajoutée aux vérifications de fin de V4).

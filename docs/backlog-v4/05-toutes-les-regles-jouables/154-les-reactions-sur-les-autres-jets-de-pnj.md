# ☑ V4-154 — Réagir aux sauvegardes des coups et sorts de PNJ en solo, et aux jets de monstres à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-153. Les fenêtres de réaction s'ouvrent sur la sauvegarde qu'une capacité de PNJ impose en solo, et sur la sauvegarde ratée d'un allié à la table. Restent des jets qui se font d'un trait.

**À faire.**
- **Solo** : la sauvegarde qu'impose la touche d'une attaque de PNJ (`resoudreAttaquePnj`, un venin, une goule qui paralyse) ouvre la fenêtre du personnage, comme `fenetreSurSauvegardeDuPj` pour une capacité ; et les sorts de PNJ qui imposent un état (Terreur, Charme-personne), que `sortDuTour` écarte encore : décider quand un PNJ les lance, puis poser leur état par l'exécuteur (V4-120) avec la même fenêtre.
- **Table** : les capacités à sauvegarde d'un monstre sur un PJ (`monstresALaTable.ts`) passent par une demande de sauvegarde (ou une fenêtre) plutôt que d'un trait ; un test de monstre lancé par le moteur ouvre la fenêtre des PJ (Mots cinglants).

**Critères d'acceptation**
- [x] En solo, un barde que la griffe d'une goule touche peut jouer Contre-charme ou Indomptable sur la sauvegarde qu'elle impose.
- [x] En solo, un PNJ lance Terreur sur le personnage ; sa sauvegarde ratée ouvre la fenêtre.
- [x] À la table, le souffle d'un monstre sur un PJ laisse sa joueuse réagir sur sa sauvegarde.
- [x] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

Le test d'un monstre à la table (Mots cinglants) part dans **V4-156** : le moteur ne lance encore aucun test de monstre à la table.

**Dépend de.** V4-153, V4-120.

## Ce qui a été fait

Sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord », 11 décembre).

- **Solo, la touche d'un PNJ qui impose une sauvegarde** (morsure venimeuse, griffe qui paralyse) : les dés de l'attaque sont gardés (`desEnregistres`, `npcRolls.ts`) ; si le personnage rate une sauvegarde qui n'est pas ratée d'office, sa fenêtre s'ouvre avec les états en jeu. La pause (`npcEnPause.sauvegardeDuCoup`) garde l'issue d'une réussite, calculée en rejouant les mêmes dés (`desRejoues`) : rien n'est relancé. Une réaction jouée d'office qui fait passer la sauvegarde remplace tout de suite dégâts et états.
- **Solo, les sorts de PNJ qui imposent un état** : `sortsJouables` donne les états du sort, et `sortDuTour` choisit d'abord un sort qui impose un état que la cible ne porte pas encore. Les cibles qui ratent prennent l'état ; un sort de concentration ou à sauvegarde répétée le tient par un effet qui dure (`effetDEtatsDuSort`, déplacé dans le noyau `npcSpells.ts`, partagé avec la table). La sauvegarde ratée du personnage ouvre sa fenêtre (pause `npcEnPause.sortDuPnj`). Après un Contresort raté, l'état du sort qui part est posé aussi. Le personnage refait ses sauvegardes répétées à la fin de son tour, juste avant ceux des PNJ.
- **Table, capacité ou sort d'un monstre sur un PJ joué par une personne** (`monstresALaTable.ts`) : sa sauvegarde lui est demandée (ADR 0044) au lieu d'être lancée d'un trait. Les dégâts sont figés (un seul lancer pour toutes les cibles), et la moitié est figée pour une réussite. Les états, la source (un sort, l'état imposé) et l'effet qui dure (`hold`) sont figés aussi. Le Contre-charme des autres PJ est noté par le MJ (`effect.allies`, V4-153). Le désavantage ou l'avantage (Esquiver) est figé dans la demande (`roll_mode` accepte désormais `advantage`). Un PJ que ses états font rater d'office, ou que le MJ joue, est tranché tout de suite, comme avant. `resoudreSortDePnj` joue une cible `demandee` ratée sans dé, pour figer ses dégâts (`figes`).
- Tests : `actionsDeCreature.test.ts`, `npcSpells.test.ts`, `npcSpellCasting.test.ts`, `soloNpcTurnsReactions.test.ts`, `monstresALaTable.test.ts`, `etats.test.ts`.

## Limites

- En solo, si l'attaque ou ses dégâts ont déjà ouvert une fenêtre (Bouclier, Mots cinglants), la sauvegarde imposée par la même touche n'en rouvre pas une après la reprise.
- En solo, après un Contresort raté, l'état du sort est posé sans nouvelle fenêtre sur la sauvegarde du personnage (sa réaction est déjà prise).
- Les dégâts d'un sort réussi avec Esquive totale sont recalculés de façon approchée en solo (`degatsAvecDerobade`).
- **V4-156** (fait) : un test de monstre lancé par le moteur à la table (s'échapper d'une lutte, une opposition), et les Mots cinglants qui s'y offrent.

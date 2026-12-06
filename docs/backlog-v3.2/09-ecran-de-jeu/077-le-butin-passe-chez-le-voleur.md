# ☑ V3.2-77 — Le butin passe chez le voleur, le capturé est enfermé · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre (ADR 0123, addendum)**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur : « faire passer la bourse volée ou les objets volés dans l'inventaire de l'autre », « donner un lieu à la captivité ».

**Critères d'acceptation**
- [x] Tests du noyau : le butin est toute la bourse et ce que la victime tient en main, jamais un objet caché, ce qu'elle porte sur elle ni le fond du sac ; ce qui sort d'un sac entre tel quel dans l'autre.
- [x] « Annuler ce tour » remet aussi le sac du voleur.
- [x] Tests du noyau : le capturé est enfermé dans une cellule du wiki si le lieu en a une, sinon une cellule esquissée ou une pièce fermée à clé ; le garde l'y mène, les autres restent.

**Fait.** `butinVisible` (`src/core/rules/loot.ts`) rend les deux moitiés d'un même transfert ; `sortDuPersonnageVaincu` les règle par `applyTrade`, comme une vente : le personnage donne, le voleur reçoit. Le sac du voleur d'avant le tour va dans le journal (`others_inventory_before`), que l'annulation relit (`lastUndoableTurn`, testé). `pieceDeCaptivite` (`rooms.ts`) et `emmenerEnCaptivite` (`soloDowned.ts`) : une fois le combat clos, la scène part au lieu où travaille le garde (lien `works_at`), puis le garde y enferme le personnage. Vérifié sur une copie locale : Mabelle détrousse Bram (12 po 4 pa et sa dague passent dans son sac) ; l'annulation rend tout à Bram.

**Reste.** S'évader, être jugé ou libéré : la captivité n'a pas encore de suite. Un voleur qui prend les bijoux ou l'armure. Ce que le personnage sait de qui l'a volé (pour le retrouver).

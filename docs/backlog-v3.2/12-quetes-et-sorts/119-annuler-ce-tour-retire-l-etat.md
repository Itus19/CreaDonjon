# ☑ V3.2-119 — « Annuler ce tour » retire l'état posé sur un adversaire · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Trouvé en faisant V3.2-97 : l'annulation retire les effets durables posés sur le personnage depuis le début du tour (`deleteFeatureEffectsCreatedSince`, filtré par `entity_id`), mais pas ceux posés sur une ligne de combat (`combat_participant_id`). Annuler un sort de concentration qui a immobilisé un gobelin laisse l'effet en base.

- Étendre le retrait aux effets posés pendant le tour sur les lignes du combat de la partie, avec la même borne de temps. Seul le personnage solo administre son monde : l'écriture reste directe.

**Critères d'acceptation**
- [x] Test d'intégration : lancer Immobilisation de personne en combat, annuler le tour, plus aucun effet ni état sur la ligne du gobelin.

*Fait le 29 novembre.* Plus large que prévu : l'annulation ne rendait aucune ligne de combat, pas même ses PV. `lastUndoableTurn` relève désormais les lignes que le tour a changées (le `before` des événements `combat`, le premier de chacune) ; l'annulation les rend (PV, PV temporaires, états, concentration, ressources) avant l'état du personnage, et retire les effets posés sur des lignes depuis le début du tour. Un combat ouvert par le tour part entier, comme avant. Pas rendu : le numéro de round, et un effet qu'une fin de round a fait expirer pendant le tour.

# ADR 0163 — Le Châtiment dans la fenêtre des dégâts, l'immunité portée par une aura

**Statut :** proposée (10 décembre 2026, V4-131 et V4-146).

**Contexte.** Le Châtiment divin 2024 se lance « par une action Bonus, aussitôt après avoir touché avec une arme de corps à corps ou à mains nues » : 2d8 radiants, +1d8 par niveau d'emplacement, +1d8 contre un Fiélon ou un Mort-vivant, doublés au critique. Les Frappes radiantes ajoutent 1d8 à chaque coup au corps à corps. Les Auras de dévotion et de courage immunisent le paladin et ses alliés proches contre Charmé et Effrayé ; l'immunité à un état n'existait que sur la fiche (Rage aveugle, V4-130).

**Options.**
1. Un module propre au paladin, comme le Coup brutal (V4-130) : un bouton à la table (esquisses), une phrase en solo.
2. **La fenêtre de réaction des dégâts** (ADR 0075), qui sert déjà l'Attaque sournoise, en solo comme à la table, avec trois ajouts au noyau.

**Décision.** Option 2, sans écran neuf. `add_damage` double ses dés au critique (`PendingRoll.critical`) et ajoute `extra_vs` (des dés en plus contre des types de créature, `PendingRoll.targetCreatureType`, lu seulement si une réaction en dépend). Une réaction de jet qui coûte l'action Bonus n'est proposée que si le budget du tour l'a encore, et se joue avec ce budget (`EligibleReaction.bonus`, `skipBudget` faux à la reprise) ; une seule par personnage et par fenêtre. Les armes de corps à corps portent la propriété de jet `melee`. Le Châtiment est une activation sur le sort (par emplacement) et sur l'aptitude (sans emplacement, une fois par repos long). L'immunité : la cible `immune_condition.<état>` se lit aussi dans les auras (`immunitesDEtatRecues`), et `applyResolvedEffects` réunit la fiche du PJ, ses effets et les auras des PJ proches avant de poser un état (`immunitesDEtatDesCibles`).

**Conséquences.** L'Attaque sournoise double désormais ses dés au critique (règle du SRD qu'elle oubliait). Complément du 11 décembre (avant la fusion, à la demande de l'auteur) : un sort de réaction dont les formules lisent `slot.level` est proposé une fois par niveau d'emplacement libre (`ReactionCandidate.slotLevel`) ; les dégâts ajoutés dans un type restent à part (`PendingRoll.damage.ajouts`, `partsDesDegats`) et s'appliquent dans ce type ; un état déjà posé dont la créature est immunisée ne compte plus (`profilDEtats({ immunites })`), l'état restant sur la ligne. Une activation peut retirer des états d'un même geste (`removable_conditions`, Toucher réparateur).

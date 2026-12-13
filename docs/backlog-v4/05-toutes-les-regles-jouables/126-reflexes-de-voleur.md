# ☑ V4-126 — Réflexes de voleur : deux tours au premier round · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le dernier morceau du Voleur laissé par V4-125 (10 décembre). « Vous pouvez jouer deux tours lors du premier round de chaque combat. Vous jouez votre premier tour à votre rang d'Initiative normal et votre deuxième tour à ce même rang moins 10 » (SRD 5.2.1, Voleur 17).

**À faire.**
- **Solo** : au round 1, le personnage rejoue à son rang moins 10 ; les PNJ entre les deux rangs jouent entre ses deux tours (`soloNpcTurns`, ordre d'initiative), le budget du tour repart pour le second tour.
- **Table** : le traqueur d'initiative montre et joue ce second tour au round 1. C'est de l'interface : **esquisses d'abord**, et le choix de l'auteur.
- La règle se lit sur la fiche (`thief-thiefs-reflexes`), jamais en dur ; la lacune de couverture tombe.

**Critères d'acceptation**
- [x] En solo, un Voleur de niveau 17 à l'initiative 18 joue à 18 puis à 8 au round 1, une seule fois à partir du round 2.
- [x] À la table, l'esquisse choisie est codée.
- [x] Tests du noyau d'abord.

**Dépend de.** V4-125.

**Ce qui a été fait (12 décembre 2026).**
- **Fiche** : `thief-thiefs-reflexes` pose la cible `initiative.second_turn` à 10 (`modifiers-2024.json`) ; la fiche dérivée la lit (`sheet.secondTurnOffset`) ; la lacune du relevé tombe.
- **Noyau** (`roublard.ts`) : rang du second tour, partage de l'ordre autour de lui (à égalité, le second tour d'abord), ouverture d'un tour neuf (budget, réaction, limites « par tour » rendues ; les limites « par round » tiennent), marque `round|rang` sur le compte de tour, ordre du round 1 avec les seconds tours, pas du « Tour suivant ».
- **Solo** (`jouerTourDesPnj`) : au round 1, la fin du premier tour ne fait jouer que les PNJ d'entre les deux rangs, ouvre le second tour et ne change pas de round ; la fin du second fait jouer le reste. Le déroulé du combat garde ces PNJ dans le round 1 (`second_tour`).
- **Table** (esquisse A, choix de l'auteur) : le décalage se note sur le compte de tour au début du combat ; « Tour suivant » donne le second tour au rang moins 10 (journalisé, « Annuler » le défait) ; une ligne « 2e tour » en pointillés dans le traqueur, l'écran de bataille, l'écran et la bande des joueuses, disparue au round 2. La vue des joueuses rend les deux clés (migration `20261212160000_second_tour_dans_la_vue_joueuse.sql`).
- **Limites comblées (13 décembre, « Compléter d'abord »)** : la durée en rounds d'un effet posé par le Voleur ne se décompte qu'une fois au round 1, en solo (`finDuRoundSolo` sans décompte avant le second tour) comme à la table (pas de `turn_start` à l'ouverture du second tour) ; un personnage ajouté en cours de combat note son décalage à l'ajout (`addEntityParticipant`, fiche déjà lue) : sa ligne « 2e tour » paraît aussitôt.
- **Après la fusion** : appliquer la migration, `npx tsx scripts/ingest-srd.ts --only=Features,Subclasses,Classes`, puis régénérer `docs/couverture-srd.md`.

# 0136 — La réputation par rumeurs de ville, tirées à la rencontre

**Date :** 2026-12-07
**Statut :** acceptée le 7 décembre 2026 (choix de l'auteur, option A, fil « Construire une réputation à la Fable »). Suit les ADR 0104 (agrégats matérialisés à la découverte), 0117 (l'IA du solo sait ce que sait le MJ) et 0122 (ce que les PNJ savent du personnage).

## Contexte

L'auteur veut une réputation dans l'esprit de *Fable* : les actes du personnage se savent, se propagent, se déforment, et une ville ou une faction le juge. Ajout du 7 décembre : en entrant dans une ville nouvelle, la réputation le précède parfois. Contraintes : un PNJ ne sait que ce qu'il a appris (ADR 0122), les valeurs dérivées ne sont jamais stockées (règle 16), les plans gratuits (`docs/QUOTAS.md`).

## Options

- **(A) Rumeurs par ville et par faction, tirées à la rencontre.** Le haut fait est stocké ; sa diffusion dans une ville (portée, déformation, voyage) se calcule ; un PNJ rencontré tire à graine fixe s'il l'a entendue, puis la juge selon ses convictions.
- **(B) Une jauge par ville**, renommée et bien/mal, comme *Fable*. Simple, mais chaque habitant sait tout, contre l'ADR 0122.
- **(C) Bouche à oreille simulé PNJ par PNJ**, heure par heure. Le plus fidèle, mais un calcul et des écritures pour chaque PNJ de chaque ville.

## Décision

**(A)**, détaillée dans `specs/reputation.md`.

1. Une table `pc_deeds` (V3.2-166) : nature dans une liste fermée, gravité, lieu, ville, heure, témoins, victime et faction, véracité, tour d'origine. RLS MJ seulement, comme `npc_knowledge`.
2. Rien d'autre n'est stocké pour la rumeur : portée, déformation, voyage, renommée et jugement sont des fonctions pures de `src/core/reputation/`.
3. À la rencontre, ce qu'un PNJ a entendu est figé dans `npc_knowledge` (source `rumour`) et son jugement devient un souvenir `attitude_events` d'origine `system`.
4. À l'arrivée dans une ville nouvelle, une rumeur répandue peut se manifester (tirage à graine fixe, une au plus).
5. La personne qui joue ne voit que ce que son personnage a entendu de lui : une facette `rumour:<id>` de la ville.

## Conséquences

- Une migration en V3.2-166 (`pc_deeds`, et `set_deed` dans `ai_proposals.kind`), une petite en V3.2-170 (`pc_titles`).
- Coût : une lecture des hauts faits de la partie par arrivée ou rencontre, une écriture par haut fait. Aucun sondage.
- Un PNJ croisé avant qu'une rumeur arrive ne la découvrira qu'en la recevant d'un autre (`npc_share`) : la rencontre ne se rejoue pas. Limite acceptée ; un second tirage à chaque nouvelle journée passée ensemble pourra s'ajouter si le jeu le demande.

*Note du 27 décembre 2026 (V4-23, ADR 0148) : le récit ne propose plus ni haut fait ni surnom. Le moteur lit le geste sur la phrase et le résultat du tour (`src/core/psyche/gestesDuTour.ts`), et le surnom vient d'une table (`src/i18n/surnomsFr.ts`). `set_deed` et `set_title` restent dans `ai_proposals.kind` pour les anciennes lignes.*

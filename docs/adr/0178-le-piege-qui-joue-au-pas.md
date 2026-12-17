# 0178 — Le piège du plan joue au pas, au nom de la personne qui bouge son jeton

**Date :** 2026-12-17
**Statut :** acceptée (V4-96, choix de l'auteur : « jouer seul, avec migration »)

## Contexte

Un piège du bloc « Pièges » (réservé au MJ) se pose sur les cases du plan d'un combat (esquisse C). Il doit jouer quand un jeton entre sur ses cases. Le pas d'une joueuse passe par le serveur avec ses droits : la RLS lui cache le bloc et lui refuse son écriture, comme celle des obstacles du combat. Une première version faisait jouer le piège depuis l'écran de bataille du MJ, qui voit les cases : rien ne jouait écran fermé.

## Options envisagées

- **Écran du MJ** : le client du MJ repère le passage et appelle la route du MJ. Aucune migration, mais rien ne joue écran fermé (au mieux un rattrapage à l'ouverture).
- **Lecture et écriture signées** (ADR 0041, 0069) : deux fonctions `security definer` qui n'obéissent qu'à une demande signée par le serveur.
- **Second module privilégié** (service role) : contraire à la règle absolue 2.

## Décision

**Lecture et écriture signées.** `public.engine_read_combat_traps` rend les blocs « Pièges » du monde qui portent un piège posé sur ce combat ; `public.engine_spring_trap` écrit le piège qui a joué (son état d'après, calculé par le moteur, à version vérifiée), la facette « il a joué » pour toute la table et les obstacles du combat avec ses cases (sorte `trap`). Le moteur décide de tout en TypeScript (`piegesAuPas.ts`, appelé par `moveParticipant`) ; la base n'applique que ce qui est signé, et seulement sur un piège déjà posé sur ce combat.

## Conséquences

Rien du bloc ne repart au client : seuls les faits du piège, au journal du combat, qui disent ce que la table voit (il a joué). Le pas coûte une lecture signée de plus. Sans clé de signature ou sans la migration, le pas reste joué et aucun piège ne joue (erreur au journal du serveur). Le geste « passage » de l'écran du MJ disparaît : un seul chemin, pas de double déclenchement.

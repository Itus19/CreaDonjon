# ADR 0168 — Une seule réponse à une offre de réaction

**Statut** : proposée · **Ticket** : V4-169 · **Date** : 12 décembre 2026

## Contexte

Depuis V4-162, une offre de réaction (Représailles, Contresort contre le sort d'un monstre) ou d'attaque d'opportunité s'ouvre des deux côtés : chez la joueuse et chez le MJ. L'offre vit dans `combat_participants.turn_usage.once`. La réponse relisait l'offre, lançait les dés, puis réécrivait le compte de tour sans contrôle : deux réponses au même instant jouaient deux fois la réaction (deux jets, deux fois les dégâts, ou un sort de monstre lancé deux fois). Les demandes de sauvegarde, elles, passent déjà par `answer_save_request`, atomique.

## Options

1. Une table des réponses, une ligne par offre, avec une contrainte d'unicité. Une table de plus pour une donnée qui vit déjà dans `turn_usage`.
2. Une écriture conditionnelle dans `apply_engine_change` : le changement `turn_usage` dit la clé d'offre qu'il prend (`expect_once`) ; la base n'écrit que si la ligne la porte encore.
3. Un verrou côté serveur : ne tient pas entre deux instances de l'app.

## Décision

Option 2 (migration `20261212130000_une_seule_reponse_a_une_offre`). Toute réponse à une offre, celle du MJ comprise, prend l'offre par ce changement signé **avant tout jet** (`prendreOffre`, `opportunitesTable.ts`). La condition est relue par Postgres sur la ligne verrouillée : de deux appels simultanés, un seul écrit ; l'autre reçoit « offre déjà prise » (code `CD409`), et le serveur répond « plus en attente ». Pour le Contresort d'un personnage contre un monstre, c'est le sort suspendu (`sort_de_monstre_en_attente`) que la réponse prend.

## Conséquences

- Aucune table, colonne ni politique RLS nouvelle ; `apply_engine_change` garde tout le reste de `20261209180000`.
- Le MJ écrit désormais ces comptes par le changement signé, comme une joueuse : un appel à la base, le même qu'avant.
- La réaction est datée au moment où l'offre est prise ; un jet qui échoue ensuite (réseau) laisse la réaction dépensée, à corriger à la main (V4-160) ou par « Annuler ».
- Le Contresort d'un monstre contre le sort d'un personnage reste au seul MJ : pas de course, pas de changement.

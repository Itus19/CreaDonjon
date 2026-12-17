# ADR 0176 — La mort datée par la base, et le malus du retour déduit d'un nombre

**Statut** : proposée · **Date** : 16 décembre 2026 · **Ticket** : V4-175

## Contexte

Retour à la vie (une minute), Rappel à la vie (dix jours) et Résurrection (un siècle) demandent depuis quand la créature est morte. V4-112 ne le savait que pendant le combat en cours (au plus `round` rounds), et refusait tout le reste. La mort arrive par une dizaine de chemins : le serveur du solo, l'outil de dés du MJ, un changement signé d'une joueuse (`apply_engine_change`, en SQL), le Mot de pouvoir mortel.

## Options

A. Un déclencheur de la base pose la date au passage, quel que soit le chemin. B. Chaque service écrit la date quand il tue (dix endroits, et les changements signés hors de portée du code). C. Relire le journal des événements pour retrouver le coup mortel.

## Décision

A. La date est un fait (règle 16), forme commune `{ combat?: { id, round }, time?: { day, hour, minute } }` : le combat en cours et son round, l'heure de la scène quand la partie en a une ; `{}` : mort sûre, moment inconnu.
- Une fiche meurt à trois échecs : `entity_runtime_state.state.died_at`, posée par `app.stamp_runtime_death`, effacée au retour.
- Une ligne de combat tombe à 0 PV (un monstre en meurt) : colonne `combat_participants.zero_hp_at`, posée par `app.stamp_participant_zero_hp`.
- Le déclencheur remplace toute valeur envoyée par un client ; une fiche déjà morte garde sa date. Seule une ligne insérée telle quelle (une sauvegarde rendue, ADR 0140) garde la sienne.
- Le délai se calcule (`minutesDepuisLaMort`) : dans le même combat, les rounds ; sinon l'heure de la scène ; sans repère commun, inconnu, et le sort ne relève pas.

Le malus du retour (–4 aux Tests d20) est un effet qui dure dont la charge garde **le nombre** (`malusDuRetour`) ; ses modificateurs (`attack`, `save`, `check`) s'en déduisent à la lecture, et un repos long baisse le nombre jusqu'à 0. `check` vaut désormais pour tous les tests de caractéristique, compétences et initiative comprises.

Une joueuse qui relève à la table passe par `public.engine_raise_dead`, à part d'`apply_engine_change` (comme `engine_set_participant_usage`, ADR 0041) : PV rendus, jets contre la mort remis à zéro, Inconscient levé.

## Conséquences

Une créature morte avant la migration n'a pas de date : la borne de V4-112 reste pour une ligne du combat en cours. La table sans heure de scène ne relève hors combat qu'avec une date de combat commune. Un PNJ ne prend pas de repos joué : son malus du retour garde l'heure de jeu du retour (`revenuA` dans la charge de l'effet, un fait) et perd un point par jour de jeu entier, calculé au jet (`malusDuRetourDUnPnj`), jamais réécrit. Sans horloge de scène, le « Repos long » de toute la table le baisse d'un point (une fois, après les PJ).

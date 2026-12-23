# ☑ V4-20 — Le moteur lit seul les déplacements et fixe la durée · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui c'est le récit qui propose `move_to`, `walk_street`, `enter_room`, `leave_room`, `room_with` et `elapsed` ; le moteur valide après coup. Un petit modèle ne les remplit pas, et le personnage ne bouge plus. Une fois le ticket fait, le moteur lit le déplacement dans la phrase **avant** le récit, et la scène est déjà à jour quand l'IA raconte l'arrivée.

**À faire.**
- Dans `src/core`, tests d'abord : un verbe de mouvement plus un nom de la liste fermée des lieux accessibles, des pièces du lieu ou des rues voisines (sans accents, sans casse, articles ignorés). Un seul candidat : le moteur déplace. Plusieurs ou aucun : il ne devine pas (voir V4-25).
- Qui suit : les compagnons du groupe, et tout présent à qui la phrase le demande, s'il y consent (attitude, but).
- La durée : une table par type d'action (parole, fouille, trajet dans le lieu, dans la ville) à la place de `elapsed`, bornée comme `advanceSceneAfterNarration` aujourd'hui. Le saut de temps reste le choix de la personne qui joue (ADR 0112).
- Une pièce qui n'existe pas encore se tire du plan du lieu (ADR 0132), jamais du récit.
- Sert les deux rôles : une fois en place, ces six champs sortent du schéma du rôle complet (ADR 0148, point 8).

**Sous-tâches Haiku** : recenser les phrases de déplacement du corpus de classement.

**Critères d'acceptation**
- [x] « je monte dans ma chambre », « je sors dans la rue », « je vais au temple » déplacent sans modèle (tests sur un corpus d'au moins trente phrases).
- [x] Une phrase à deux lieux possibles ne déplace pas.
- [x] Le récit reçoit l'arrivée comme un fait établi.
- [x] Le rôle complet joue les mêmes tours sans régression.

**Dépend de.** Rien.

**Ce qui a été fait** (22 décembre 2026).
- `src/core/rules/deplacementLu.ts` (tests d'abord, corpus de 30 phrases et 49 tests) : `lireDeplacement` lit un verbe de mouvement (lexique `DEPLACEMENT_FR`) et un nom des lieux accessibles, des pièces connues ou du dehors, par son nom entier, sa tête ou sa fin (« temple » pour « Temple de Lathandre »), sans accents ni casse, articles et possessifs ignorés, paroles entre guillemets et négations écartées. « Je vais » suivi d'un infinitif (« je vais demander ») est un futur proche, pas un trajet. Un nom entier l'emporte sur la partie d'un autre ; deux candidats rendent `ambigu`. Un verbe qui quitte sans autre but sort de la pièce, sinon du lieu.
- **Qui suit** : le familier, les personnes à gages et les morts animés d'office (comme avant) ; un présent invité (« avec Bran », « Ysolde, suis-moi », « m'accompagner ») suit s'il a au moins 20 d'amitié pour le personnage ou s'il le défend (`consentASuivre`) ; sinon le fil dit qu'il reste.
- **Une pièce que le wiki n'a pas** se tire des espaces du type de lieu (`piecesDuPlanDuLieu` : une auberge a chambre, cuisine, cave, cour, écurie), avec un gabarit de plan qui la reconnaît à son nom (ADR 0132) ; elle naît en esquisse et entre dans le wiki à la seconde visite, comme avant.
- **La durée** : `minutesDuGeste` (geste 1 min, pièce 1 min, lieu voisin 2 min, temps de parole, une heure au plus, rien en combat) remplace `elapsed`, comptée avant le récit ; la marche dans les rues reste celle de `marcherEnVille`. `advanceSceneAfterNarration` ne fait plus que dire les allées et venues.
- `src/server/services/deplacementDuTour.ts`, appelé dans `applyResolvedTurn` : la lecture en base (lecteur, arêtes, voisins, pièces) ne part que pour une phrase de mouvement ; le déplacement passe par les mêmes fonctions qu'avant (`moveSceneAfterNarration`, `applyRoomAfterNarration`), une fois la scène du tour écrite, et le fait (« Le personnage se rend à : … ») part dans les changements que le récit reçoit. La scène relue part dans la réponse. Un départ en voyage refusé faute de lieu de la carte s'efface devant un pas dans la ville.
- `move_to`, `walk_street`, `enter_room`, `leave_room`, `room_with` et `elapsed` sortent du schéma et de la consigne du rôle complet ; une ligne de la consigne dit qu'un déplacement des changements est déjà fait. 11 045 tests unitaires verts.
- **Limites** : une phrase ambiguë ou sans nom reconnu ne bouge pas (« je vais voir le forgeron » sans lieu nommé) ; la question à la personne attend V4-25. Le seuil d'amitié de 20 est un réglage par défaut.

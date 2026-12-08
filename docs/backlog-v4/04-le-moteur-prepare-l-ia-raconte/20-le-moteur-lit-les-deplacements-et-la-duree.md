# ☐ V4-20 — Le moteur lit seul les déplacements et fixe la durée · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] « je monte dans ma chambre », « je sors dans la rue », « je vais au temple » déplacent sans modèle (tests sur un corpus d'au moins trente phrases).
- [ ] Une phrase à deux lieux possibles ne déplace pas.
- [ ] Le récit reçoit l'arrivée comme un fait établi.
- [ ] Le rôle complet joue les mêmes tours sans régression.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).

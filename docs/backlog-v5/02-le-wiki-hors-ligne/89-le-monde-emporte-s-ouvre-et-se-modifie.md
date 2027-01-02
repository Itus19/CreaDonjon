# ☐ V5-89 — Sur la machine, le monde emporté s'ouvre, se modifie, et dit ce qui attend · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le monde sur la machine, il faut pouvoir y travailler avec les écrans du MJ, sans croire qu'on écrit à la table, et sans toucher à ce qui appartient au jeu en cours. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- Le monde emporté s'ouvre à `solo.localhost` avec le wiki du MJ, sous un bandeau « Monde emporté le … : ce que tu écris ici attend le retour » (spec §7, I9).
- Les outils de table n'y sont pas offerts : séances, combats, jets, messagerie, agenda, liens de partage, propositions de l'IA.
- Les fiches des personnages joueurs sont en lecture seule : un garde côté machine à côté de `canEditEntity` (règle 22 : aucun composant ne teste en dur), d'après `verrouillees` du registre.
- La marque « modifié depuis l'emport » sur une fiche et le compte de ce qui attend sur l'accueil de la machine : calculés à la lecture par le noyau (V5-86) contre le registre, jamais stockés (règle 16).
- « Oublier ce monde » : efface la copie et le registre, avec confirmation et compte des modifications en attente.
- Esquisses d'abord (bandeau, marque, accueil), catalogue mis à jour, libellés épicènes.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Modifier une fiche de personnage joueur sur la machine est refusé par le service (test).
- [ ] Un bloc modifié fait apparaître la marque sur sa fiche et augmente le compte de l'accueil.
- [ ] Les outils de table n'apparaissent pas pour un monde emporté (vérifié à l'écran, Playwright).
- [ ] Oublier un monde ne lance aucune requête vers la table.

**Dépend de.** V5-88.

**Ce qui a été fait** (à remplir à la clôture).

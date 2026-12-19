# ☐ V4-203 — À la table, toutes les demandes passent par la carte commune · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, la joueuse et le MJ voient chaque demande dans la même fenêtre, au même endroit, avec les mêmes mots.

**À faire.**
- Forme : la demande (§2.1).
- Brancher `BandeauSauvegarde`, `BandeauReaction`, `OffreReaction`, `OffreOpportunite`, `RappelPret`, `FenetreVigilant`, `FenetreDeChute` et `InvitationInitiative` sur `CarteDeDemande`, un par commit ; retirer les offres « sous la ligne ».
- Aucun canal temps réel de plus, aucune route nouvelle ; les routes de réponse ne changent pas.
- Mettre à jour les planches du catalogue touchées.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Chaque genre de demande s'ouvre dans la fenêtre commune des deux côtés ; la première réponse ferme l'autre (tests existants gardés).
- [ ] Plus aucun composant d'offre propre à une règle dans `components/shell/combat/`.
- [ ] Le nombre de requêtes d'un combat ne monte pas (`lib/cablage.test.ts`).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-202.

**Ce qui a été fait** (à remplir à la clôture).

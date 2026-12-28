# ☑ V4-203 — À la table, toutes les demandes passent par la carte commune · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Une fois le ticket fait, la joueuse et le MJ voient chaque demande dans la même fenêtre, au même endroit, avec les mêmes mots.

**À faire.**
- Forme : la demande (§2.1).
- Brancher `BandeauSauvegarde`, `BandeauReaction`, `OffreReaction`, `OffreOpportunite`, `RappelPret`, `FenetreVigilant`, `FenetreDeChute` et `InvitationInitiative` sur `CarteDeDemande`, un par commit ; retirer les offres « sous la ligne ».
- Aucun canal temps réel de plus, aucune route nouvelle ; les routes de réponse ne changent pas.
- Mettre à jour les planches du catalogue touchées.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Chaque genre de demande s'ouvre dans la fenêtre commune des deux côtés ; la première réponse ferme l'autre (tests existants gardés).
- [x] Plus aucun composant d'offre propre à une règle dans `components/shell/combat/`.
- [x] Le nombre de requêtes d'un combat ne monte pas (`lib/cablage.test.ts`).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-202.

**Ce qui a été fait** (27 décembre 2026).
- Une seule pile par page, `lib/ui/pileDeLaTable.ts` : chaque écran y dépose ses demandes, `PileDeDemandes` est seule à les dessiner. Ordre : jet suspendu, Initiative, offres du tour, chute, sauvegardes, Vigilant. Une demande fermée ailleurs disparaît d'elle-même ; si la réponse arrive trop tard (409), la fenêtre dit « déjà répondu ».
- `lib/ui/demandesDeTable.ts` fabrique une demande par source, `lib/ui/reponsesDeDemande.ts` traduit la réponse choisie dans le corps que chaque route attend déjà. Aucune route, aucun canal, aucune migration.
- Chez la joueuse : fenêtre sans voile, y compris pour l'Initiative (autrefois une modale). « Plus tard » la range derrière une pastille. Un dé saisi reste dans sa case si une offre passe devant.
- Chez le MJ : `ListeDeDemandes` dans l'onglet « En attente » de l'écran de bataille, dans le suivi d'initiative au petit écran et dans l'outil Table. La modale enchaîne les demandes du même genre. Seuls un jet suspendu et une chute s'ouvrent seuls. Le MJ garde « Continuer sans attendre ».
- Les choix d'une offre (danse, soin de fin) se lisent quand elle s'affiche ; chez le MJ, seulement quand il l'ouvre : moins de lectures qu'avant.
- Retirés : `BandeauSauvegarde`, `ListeSauvegardesMj`, `BandeauReaction`, `OffreReaction`, `OffreOpportunite`, `RappelPret`, `FenetreVigilant`, `VigilantMj`, `FenetreDeChute`, `InvitationInitiative`, `InitiativesAttendues`, `CarteDeDanse`, et leurs libellés. `OffresDeLaJoueuse` devient `GestesDeLaJoueuse`.
- Catalogue : planche « Mécaniques, la demande » complétée ; les planches des composants retirés sont ôtées d'« Outils du MJ ».

**Écart au ticket.** Un commit pour l'ensemble, pas un par composant : tous partagent la même pile, et deux systèmes côte à côte se seraient recouverts à l'écran.

**Pour V4-204.** Les conversions du solo existent (`lib/ui/demande.ts`) ; la carte s'y pose avec `forme="fil"`, sans la pile de la page.

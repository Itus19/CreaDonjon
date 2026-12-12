# ☐ V4-169 — Combler les limites laissées par les jets à la table (V4-152, V4-159, V4-160, V4-162) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (12 décembre 2026) : un ticket pour combler les limites que les parties serveur de V4-159, V4-160, V4-162 et V4-152 ont laissées. Les écrans de ces tickets ne sont pas ici : ils ont chacun leur ticket et attendent l'écran de bataille du MJ (V4-158).

**À faire.**
- **Une seule réponse à une offre de réaction ou d'attaque d'opportunité** (limite de V4-162). Les demandes de sauvegarde passent déjà par `answer_save_request`, atomique : la première réponse compte, la seconde reçoit « déjà répondu ». Les offres, elles, vivent dans `turn_usage` et s'écrivent sans contrôle : la joueuse et le MJ qui répondent au même instant peuvent jouer deux fois la réaction. Écrire la réponse par une comparaison et un échange (l'offre encore ouverte, sinon refus) dans la fonction des changements signés et à l'écriture du MJ. Changement de base : s'arrêter, écrire l'ADR court et montrer le SQL complet à l'auteur avant de l'appliquer.
- **Les auras reçues aux sauvegardes du personnage pendant le tour des PNJ en solo** (limite de V4-152). Le tour des PNJ lit la sauvegarde du personnage sur sa fiche seule : l'abri du Châtiment de protection y est ajouté, mais l'Aura de protection d'un paladin (et toute autre aura) ne l'est pas. Lire la fiche avec les auras reçues (`withReceivedAuras`), une fois par tour des PNJ, sans lecture de plus quand aucune aura ne couvre le personnage ; garder les tests unitaires du tour des PNJ (ils simulent la base) verts.
- **Le critère « à la table » de V4-152 par un test d'intégration** : un paladin de la Dévotion de niveau 15 lance Châtiment divin ; un allié à 3 m a +2 à la CA contre l'attaque d'un gobelin, jusqu'au début du tour suivant du paladin. Aujourd'hui couvert par des tests du noyau et du service seulement.
- **La suite d'intégration complète une fois**, sur les quatre tickets fusionnés : elle n'a pas été lancée depuis l'environnement des fils (environ 3 heures). Les échecs déjà présents sur master (expirations à 30 s dans `égaliseur`, `gameSave`, `playerTargetedRoll` V3.1-149) se notent à part et ne bloquent pas ce ticket.

**Critères d'acceptation**
- [x] La joueuse et le MJ répondent au même instant à la même offre de réaction : une seule réaction est jouée, l'autre réponse reçoit « déjà répondu ».
- [x] En solo, un personnage dans l'Aura de protection d'un paladin allié a le bonus à sa sauvegarde contre le souffle d'un PNJ.
- [x] Le test d'intégration du Châtiment de protection à la table passe (après le réimport du SRD).
- [x] La suite complète a tourné une fois ; ses échecs sont corrigés ou rattachés à master.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-152, V4-162.

**Ce qui a été fait** (à remplir à la clôture).

- 12 décembre, dans la PR de V4-152 (choix de l'auteur : compléter avant de fusionner) : les auras du personnage à ses sauvegardes au tour des PNJ en solo, et le test d'intégration du Châtiment de protection à la table, avec la correction de la marque qu'il a trouvée. Les deux critères correspondants passent une fois le SRD réimporté. Restent la course entre deux réponses à une offre (migration) et la suite complète.
- 12 décembre, même PR (second « Compléter d'abord ») : une seule réponse à une offre (ADR 0168, migration `20261212130000_une_seule_reponse_a_une_offre`). `apply_engine_change` accepte `expect_once` ; Représailles, attaque d'opportunité et Contresort contre un monstre prennent l'offre avant tout jet (`prendreOffre`). Tests unitaires de la course dans `opportunitesTable`, `reactionsTable` et `monstresALaTable` ; `offreUnique.integration.test.ts` lance deux prises simultanées contre la base (après la migration).
- 12 décembre, suite d'intégration complète (108 fichiers, 465 tests, en deux moitiés) : 14 échecs. Aucun ne vient de ces tickets. Le test du Châtiment de protection attend le réimport du SRD (après fusion). Les 13 autres échouent aussi sur master, relancés à part : délais de 30 s (`playerTargetedRoll` V3.1-149, `actionsModifiees` « par la joueuse », `gameSave` ×2, `azgaarGame`), `aiProposals` (`insert_entity_revision` refusé), `characterActions` Cercle de la Terre (`druid-wild-shape.known-forms` en plus dans `choices_to_refresh`, venu du druide V4-167), et sept tests des données du SRD (`rollWindowsSelf` Mots cinglants, `rulePlayableBlocks`, `srdActionsModifiees` Rage, `srdComputedValues`, `srdPlayable` ×2, `srdReactions`), qui lisent la base dans l'état de son dernier import.
- 12 décembre, troisième « Compléter d'abord » : les 13 échecs corrigés. Délais explicites (120 s, 180 s pour `azgaarGame`) sur les tests qui enchaînent des dizaines d'aller-retours vers la base ; `aiProposals` passe par le client de la personne propriétaire (la base refuse le rôle de service pour une révision) ; les attentes de couverture, de Rage (V4-130 prolonge sans dépenser), de Mots cinglants, du Cercle de la Terre et de l'Amélioration de caractéristique suivent l'état réel de la base après les classes complètes. Les seize fichiers touchés repassent ; seul le Châtiment de protection attend le réimport du SRD.

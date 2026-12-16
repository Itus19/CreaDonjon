# ☑ V4-175 — La mort datée, le malus du retour, et révéler, relever, dissiper à la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-112 (12 décembre 2026). Les briques C16, C17 et C20 sont dans le noyau et jouées en solo, avec trois manques : le moteur ne note pas quand une créature meurt, le malus de –4 de Rappel à la vie et de Résurrection n'est pas posé sur la fiche, et la table (MJ humain) n'a pas de bouton pour ces sorts.

**À faire.**
- **Dater la mort** : à la mort d'une créature (trois échecs, monstre à 0 PV, Mot de pouvoir mortel), noter l'heure de jeu et le round, sans valeur dérivée stockée (règle 16) : une date est un fait, pas un calcul. Où la ranger (ligne de combat, état de jeu, page du défunt) est la décision du ticket ; une migration se montre en SQL complet à l'auteur d'abord. `verdictDeRelevee` lit alors un délai exact, et Rappel à la vie ou Résurrection relèvent hors combat (le corps d'un compagnon, un PNJ tué la veille).
- **Le malus du retour** : un effet qui dure posé au retour (–N aux jets d'attaque, de sauvegarde et de compétence ; un test de caractéristique sans compétence n'a pas encore de cible de modificateur), que chaque repos long baisse d'un point (`malusApresReposLong`).
- **À la table** : esquisses d'abord (règle de l'auteur), puis les trois sorts dans l'outil de dés du MJ et de la joueuse : la détection rend sa phrase, relever et dissiper tranchés par le serveur (`verdictDeRelevee`, `dissiper`), le test d'incantation lancé par le serveur ou aux vrais dés (V4-159).
- **Les PNJ lanceurs** : un PNJ allié relève le PJ mort dans le délai (la partie solo ne finit alors pas, ADR 0124), dissipe un sort sur un allié.

**Sous-tâches Haiku** : lister les monstres du SRD qui lancent Retour à la vie, Dissipation de la magie ou une Restauration.

**Critères d'acceptation**
- [x] Rappel à la vie, lancé hors combat sur une créature morte la veille, la ramène avec 1 PV et le malus de –4, qui baisse d'un point au repos long suivant.
- [x] Retour à la vie au 12e round d'un combat sur une créature tombée au 11e : réussi (aujourd'hui refusé, faute de date).
- [x] À la table, la joueuse lance Dissipation de la magie sur un allié Immobilisé : l'effet tombe, le journal le dit.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-112.

**Ce qui a été fait** (16 décembre 2026, ADR 0176, migration `20261216120000_la_mort_datee`).
- **La date** : posée par la base (déclencheurs), `state.died_at` d'une fiche à trois échecs, `combat_participants.zero_hp_at` d'une ligne à 0 PV ; le round du combat en cours et l'heure de la scène. `minutesDepuisLaMort` (`relever.ts`) : les rounds dans le même combat, sinon l'heure ; sans repère commun, refus. Vérifié sur un Postgres local (chute, garde, valeur forgée remplacée, retour qui efface).
- **Le malus** : effet `effetDuRetour` (nombre `malusDuRetour`, modificateurs `attack`, `save`, `check` déduits) ; un repos long le baisse (`expireEffects`, réécrit par `effectExpiry.ts`), parti à 0. `check` vaut maintenant pour tous les tests de caractéristique (compétences, initiative). Tests : `mortDatee.test.ts`, `sheetComputedValues.test.ts`.
- **Relever** (`releverUnMort`, ex-`releverSolo`) : hors combat aussi (fiche datée), PV max lus sur la fiche ; malus posé au retour.
- **À la table** (esquisses A + A, choix de l'auteur) : Relever, Dissiper, Déceler dans la rangée du sort (`classerSort` → `geste`), fenêtre de dés ; Dissiper prend un d20 de la table pour le test d'incantation, le serveur lance le reste. Au nom d'une joueuse : lectures signées, `engine_raise_dead`, `effect_add`, changements signés pour les états levés. Déceler : la phrase à qui lance (fenêtre de la joueuse, détails du MJ).
- **PNJ lanceurs** (solo) : un allié relève le PJ mort à son contact dans le délai (la partie ne finit pas), ou lève un sort hostile qui le tient (Dissipation à distance, Restaurations et Délivrance au contact).
- **Limites** : sorts de PNJ seulement en faveur du PJ (pas d'un compagnon mort) ; Déceler à la table demande une cible dans la fenêtre (n'importe laquelle) ; un malus porté par un PNJ ne baisse pas au repos ; la vue joueuse ne montre pas « dans le délai » avant le lancer (le serveur tranche) ; la relecture à l'écran va en fin de V4 (règle de l'auteur).
- Sous-tâche Haiku (monstres du SRD lanceurs) non faite : les PNJ lisent leurs sorts sur leur fiche, quels qu'ils soient.

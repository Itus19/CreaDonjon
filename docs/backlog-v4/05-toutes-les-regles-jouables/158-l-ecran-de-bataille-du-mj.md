# ☐ V4-158 — L'écran de bataille du MJ : mener tout un combat depuis l'outil Initiative · `L` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui l'outil Initiative bascule entre la liste et le plan. L'auteur veut mener une bataille entière depuis un seul écran.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Refonte de `InitiativeTracker` en trois colonnes sur grand écran : ordre du tour (PJ compris), plan, volet de la créature sélectionnée (V4-157) ; sous 1024 px, la bascule Liste / Plan actuelle reste.
- Ordre du tour compact : rang, jeton entouré de l'anneau de PV (`AnneauPv`, arc bleu des PV temporaires), nom, CA, premier état, PV chiffrés. Cliquer une ligne ou un jeton sélectionne la créature des deux côtés.
- Barre du haut : nom du combat, round, « Précédent » et « Au suivant » (créature suivante, pas round suivant), lumière, « + Créature », menace, suspendre, terminer.
- Bande du bas à onglets : Journal (jets et effets du combat, corrections « à la main » marquées), Zones et effets (zones qui durent, auras, états, avec leur durée), En attente (réactions et sauvegardes demandées), Règles (recherche d'une règle ou d'un état).
- Aucun sondage nouveau : les lectures suivent les signaux existants (`useCombatTempsReel`, `cle` de `PlanAvecZones`). Dire ce que chaque onglet charge (QUOTAS).
- Mettre à jour `docs/ARCHITECTURE.md` si une frontière bouge, et `docs/FLUX.md`.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Un combat de quatre PJ et deux monstres se mène du premier au dernier tour sans quitter l'écran.
- [ ] Sélectionner un PJ ou un monstre ouvre son volet ; ses boutons jouent les règles.
- [ ] Le journal montre les jets, les effets et les corrections à la main.
- [ ] Sous 1024 px, l'écran actuel (Liste / Plan) fonctionne comme avant.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-155, V4-157.

**Ce qui a été fait** (à remplir à la clôture).

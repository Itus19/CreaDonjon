# ☑ V4-158 — L'écran de bataille du MJ : mener tout un combat depuis l'outil Initiative · `L` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui l'outil Initiative bascule entre la liste et le plan. L'auteur veut mener une bataille entière depuis un seul écran.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**Disposition amendée le 12 décembre 2026 (choix C de l'auteur)** : `/mnt/project-files/poser-les-jetons/esquisses-bataille-a-distance.html`, esquisse C. Elle l'emporte sur la maquette pour la place de la bande du bas ; la maquette fait foi pour tout le reste.

**À faire.**
- Refonte de `InitiativeTracker` en trois colonnes sur grand écran : ordre du tour (PJ compris), plan, volet de la créature sélectionnée (V4-157) ; sous 1024 px, la bascule Liste / Plan actuelle reste.
- Ordre du tour compact : rang, jeton entouré de l'anneau de PV (`AnneauPv`, arc bleu des PV temporaires), nom, CA, premier état, PV chiffrés. Cliquer une ligne ou un jeton sélectionne la créature des deux côtés.
- Barre du haut : nom du combat, round, « Précédent » et « Au suivant » (créature suivante, pas round suivant), lumière, « + Créature », menace, suspendre, terminer.
- Colonne du centre en deux parties, **le plan puis la zone à onglets, séparées par une poignée à glisser** (la même que sur le téléphone, V4-163 : bornes pour que ni l'une ni l'autre ne disparaisse, position retenue sur l'appareil). La zone à onglets n'a que la largeur du plan ; l'ordre du tour et le volet prennent toute la hauteur de l'écran.
- Zone à onglets : Journal (jets et effets du combat, corrections « à la main » marquées), Zones et effets (zones qui durent, auras, états, avec leur durée), En attente (réactions et sauvegardes demandées), Règles (recherche d'une règle ou d'un état). Le premier onglet est écrit pour devenir le « Fil » du jeu à distance (V4-165) : une liste d'entrées datées dans l'ordre, avec une place prévue en bas pour une saisie ; à la table il s'appelle « Journal » et n'a pas de saisie.
- Aucun sondage nouveau : les lectures suivent les signaux existants (`useCombatTempsReel`, `cle` de `PlanAvecZones`). Dire ce que chaque onglet charge (QUOTAS).
- Mettre à jour `docs/ARCHITECTURE.md` si une frontière bouge, et `docs/FLUX.md`.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [~] Un combat de quatre PJ et deux monstres se mène du premier au dernier tour sans quitter l'écran.
- [x] Sélectionner un PJ ou un monstre ouvre son volet ; ses boutons jouent les règles.
- [x] La poignée agrandit le plan ou la zone à onglets et s'arrête à ses bornes ; sa position est retenue.
- [~] Le journal montre les jets, les effets et les corrections à la main.
- [x] Sous 1024 px, l'écran actuel (Liste / Plan) fonctionne comme avant.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-155, V4-157.

**Ce qui a été fait** (12 décembre 2026). `EcranDeBataille` (≥ 1 024 px et conteneur ≥ 900 px) : ordre du tour compact avec anneau de PV, plan (grille V4-155), poignée bornée 25-80 % retenue sur l'appareil (`PoigneeVerticale`, réutilisable par V4-163), zone à onglets Journal / Zones et effets / En attente / Règles, volet de la sélection (`VoletDeCombat`). Sous 1 024 px, Liste / Plan comme avant. Les gestes de l'ancienne ligne restent dans « Gestes du MJ ». Ce que charge chaque onglet : Journal = route `/fil` existante (lecture complète à l'ouverture, puis `?apres=`) ; Zones = la lecture déjà faite pour le plan ; En attente = rien ; Règles = liste des règles du monde à la première ouverture. **Complété après la revue** : la durée restante des zones (champ additif `duree`, MJ seulement) et la vitesse de la fiche d'un PJ dans la capsule. **Manque restant** : les corrections « à la main » ne sont journalisées que si faites depuis cet écran ; le journal du combat de V4-160 (`by_hand`) les montrera toutes une fois fusionné. Rendu à vérifier à l'écran.

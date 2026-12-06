# ☑ V3.2-26 — Dormir dans le récit fait un repos long · `S` · sans modèle IA — **codé (Opus)**, reste la vérification en jeu

Thème : [05-narration](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constaté le 25 novembre** : le personnage dort jusqu'à l'aube, aucun repos long n'est validé. Seul le bouton « Repos long » de la fiche l'appliquait ; un saut de temps du récit avançait l'horloge sans rien d'autre.

**Décidé par l'auteur le 26 novembre** : le moteur l'applique seul. Le sommeil vient du texte du joueur (« je dors », « je me couche », « repos long »), jamais de la narration (ADR 0112, amendement). `sommeilDemande` et `decideLongRest` (`src/core/rules/sleepRest.ts`, purs) : sans durée écrite, dormir vaut 8 h ; moins de 8 h, le temps passe sans repos ; jamais en combat ; 16 h après la fin du précédent (`scene.lastLongRestEnd`, sans changer `__v`). `turnLoop.ts` avance l'horloge, puis appelle `takeLongRest` (le même que la fiche) avec `advanceClock: false`. La phrase « Repos long : … » part dans les changements du tour.

**Critères d'acceptation**
- [x] Tests du noyau : tournures reconnues, négations et paroles ignorées, 8 h, 16 h, combat.
- [ ] Rejoué : « je vais me coucher » le soir, l'horloge passe au matin, PV et emplacements reviennent ; un second « je dors » deux heures plus tard ne rend rien.

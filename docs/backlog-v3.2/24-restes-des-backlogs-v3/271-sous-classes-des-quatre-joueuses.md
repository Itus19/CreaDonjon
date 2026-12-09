# ☑ V3.2-271 — Vérifier les sous-classes des quatre joueuses actives · `S` · sans modèle IA · Modèle conseillé : Haiku

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Le ticket V3.1-13 demandait les sous-classes manquantes pour les classes des quatre joueuses actives. Son état réel n'est pas vérifié dans le code : il faut le contrôler en base avant de décider. Reprend V3.1-13.

**À faire.**
- Reprise de : V3.1-13 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un contrôle en lecture seule, sans toucher à la base (QUOTAS.md).

**Dépend de.** rien.

**Ce qui a été fait** (9 décembre 2026, sans code).
- Contrôle en lecture seule de la base en ligne, le 7 décembre (fil « Vérifier les sous-classes des quatre joueuses »). Le monde de la table, Faerûn, utilise le ruleset « DnD 2024 ». Aucun ruleset ne contient de sous-classe hors SRD. Seules sont en base les sous-classes du SRD : Voleur, Collège du Savoir, Cercle de la Terre, Champion et Serment de Dévotion.
- Il manque 13 sous-classes pour les classes des joueuses et le Paladin PNJ :
  - Roublard : Assassin, Âme acérée ;
  - Barde : Danse, Séduction, Vaillance ;
  - Druide : Astres, Lune, Mers ;
  - Guerrier : Chevalier occulte, Maître de guerre, Soldat psi ;
  - Paladin : Anciens, Gloire, Vengeance.
  Les noms retenus sont ceux du livre de l'auteur.
- Le document de l'auteur du 9 décembre (dossier du projet `regles-personnelles/`) les contient toutes, avec les 24 autres sous-classes du Manuel.
- La saisie et l'import passent à **V4-53**.

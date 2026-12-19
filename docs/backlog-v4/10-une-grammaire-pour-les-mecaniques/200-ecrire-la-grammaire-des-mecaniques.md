# ☑ V4-200 — Écrire la grammaire des mécaniques : état des lieux, sept formes, ADR et tickets · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** L'auteur demande (18 décembre 2026) si les mécaniques ne devraient pas partager les mêmes boutons aux mêmes endroits, et s'il est trop tard. Une fois le ticket fait, l'existant est recensé, une règle dit quelle forme porte quelle mécanique, et les chantiers de convergence sont écrits.

**À faire.**
- Recenser les interfaces des règles jouables (esquisses, table, écran de bataille, solo, plan) et les regrouper par familles.
- Écrire `specs/grammaire-des-mecaniques.md`, l'ADR, la consigne de `.claude/rules/interface.md`, les tickets.
- Aucun code.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La spécification nomme les formes, donne le tableau brique → forme et les mots des boutons.
- [x] L'ADR 0179 porte le choix de l'auteur ; la consigne d'interface renvoie à la spécification.
- [x] Les tickets de convergence sont au backlog, avec leur ordre.

**Dépend de.** Rien.

**Ce qui a été fait** (18 décembre 2026). État des lieux sur la branche principale : sept formes, dont trois tiennent déjà et quatre sont dispersées (la demande : 13 composants à la table, 5 en solo ; la rangée d'action : une dizaine de copies ; le plan : un mode par ticket ; la capsule du tour : deux versions). Choix de l'auteur sur carte : la grammaire tout de suite, la convergence après le bloc des règles jouables. Écrits : `specs/grammaire-des-mecaniques.md`, ADR 0179, la consigne de `.claude/rules/interface.md`, une phrase dans `CLAUDE.md`, les tickets V4-201 à V4-211. Les numéros partent de 200 pour ne pas croiser ceux que les fils en cours prennent. Estimations de taille à confirmer à l'ouverture de chaque ticket.

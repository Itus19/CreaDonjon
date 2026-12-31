# ☐ V4-416 — Le profil d'un jeu de règles et les domaines, dans le noyau · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le moteur sait ce qu'un ruleset apporte et en déduit la source par défaut de chaque domaine.

**À faire.**
- `src/core/rules/profil.ts`, module pur, tests d'abord : `contenuDuRuleset` (a-t-il des classes, des espèces, des langues, des objets magiques, une table de prix) d'après les familles de fiches présentes ; `profilDe(contenu, origine)` ; `sourcesParDefaut(profil)`.
- Le choix de la personne (une source par domaine) est gardé avec la partie ; lire la spec pour l'endroit (réglages de table, absent du schéma d'écriture comme la graine si le domaine est fixé).
- Aucune migration : le profil se déduit.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] La base officielle SRD 5.2 donne le profil SRD ; un ruleset `personal_reference` avec classes, le profil D&D personnel ; un ruleset sans aucune classe, le profil sans classes (tests).
- [ ] Demander « les règles » pour un domaine que le ruleset ne contient pas est refusé (test).
- [ ] Une partie d'avant ce ticket se lit avec les sources qui redonnent son comportement d'aujourd'hui (test).

**Dépend de.** V4-415.

**Ce qui a été fait** (à remplir à la clôture).

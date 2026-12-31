# ☑ V4-416 — Le profil d'un jeu de règles et les domaines, dans le noyau · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le moteur sait ce qu'un ruleset apporte et en déduit la source par défaut de chaque domaine.

**À faire.**
- `src/core/rules/profil.ts`, module pur, tests d'abord : `contenuDuRuleset` (a-t-il des classes, des espèces, des langues, des objets magiques, une table de prix) d'après les familles de fiches présentes ; `profilDe(contenu, origine)` ; `sourcesParDefaut(profil)`.
- Le choix de la personne (une source par domaine) est gardé avec la partie ; lire la spec pour l'endroit (réglages de table, absent du schéma d'écriture comme la graine si le domaine est fixé).
- Aucune migration : le profil se déduit.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La base officielle SRD 5.2 donne le profil SRD ; un ruleset `personal_reference` avec classes, le profil D&D personnel ; un ruleset sans aucune classe, le profil sans classes (tests).
- [x] Demander « les règles » pour un domaine que le ruleset ne contient pas est refusé (test).
- [x] Une partie d'avant ce ticket se lit avec les sources qui redonnent son comportement d'aujourd'hui (test).

**Dépend de.** V4-415.

**Ce qui a été fait** (31 décembre 2026).
- `src/core/rules/profil.ts` : les huit domaines, leurs sources, ce qu'un jeu de règles contient (`contenuDuRuleset`), son profil (`profilDe`), ses sources par défaut (`sourcesParDefaut`) et le refus d'une source impossible (`refusDeSource`), qui dit pourquoi : hors du domaine, absente des règles, ou à venir.
- `src/server/services/profilDuRuleset.ts` lit les fiches de la chaîne, ajoutées et retirées comprises : retirer toutes les classes d'une variante donne bien le profil sans classes. Mémorisé cinq minutes.
- À la naissance d'une campagne, ses sources vont dans `table_settings.sources`, dans la même écriture. Absentes du schéma d'écriture : elles ne changent plus en jeu. Une copie de monde garde celles de sa partie d'origine.
- **Précision de la spec** : seuls les écarts à la lecture d'une partie d'avant sont gardés. Les langues et les prix n'y sont jamais : ils ont leur propre réglage, qui change en jeu, et deux réponses finiraient par se contredire. `sourcesDeLaPartie` lit le tout.
- Aucune migration.

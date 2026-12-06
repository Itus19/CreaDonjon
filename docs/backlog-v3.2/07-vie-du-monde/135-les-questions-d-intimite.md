# ☑ V3.2-135 — Les questions d'intimité · `S` · sans modèle IA — **fait le 5 décembre (PR #120)**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus** pour la banque. Demande de l'auteur : des questions sur l'intimité pour l'orientation relationnelle, la libido, l'orientation sexuelle.

**Critères d'acceptation**
- [x] L'orientation (attirance, sentiments, façon de vivre le couple) et la situation se demandent directement ; pudeur, engagement et nudité vue (surprise ↔ habitude) en dilemmes à trois réponses, deux par axe tirés parmi trois ; la nudité personnelle (gêne ↔ aisance) en une paire toujours posée, nu·e parmi des personnes nues puis seule personne nue dans un espace mixte ; le désir en un dilemme tiré parmi deux, puis le manque de tendresse et de sexualité sur une échelle de 1 à 10. Les dilemmes portent sur des normes et la conduite d'autrui, pour qu'une réponse ait le même sens quel que soit le genre. (`intimacyQuestionnaire.test.ts`)
- [x] Le désir devient l'intérêt « sexualité » (pas de champ nouveau) ; ses questions ne sont posées que si la sexualité a lieu d'être.
- [x] La banque est relue par l'auteur avant fusion (5 décembre).

**Réalisé.** `src/core/psyche/intimacyQuestionnaire.ts` (cran de 35, amorti), écran `IntimiteQuestions`. Deux champs nouveaux dans la facette `intimacy` : `nudity_self` et `nudity_seen` (JSON, 0 par défaut, aucune migration), réglables à la main dans l'éditeur.

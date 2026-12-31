# ☑ V5-52 — Créer un personnage quand les règles n'ont pas de classe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'assistant de création, les personnages tirés au sort (« un par classe ») et la montée de niveau supposent une classe. Une fois le ticket fait, un ruleset sans classes mène à une création sans cette étape.

**À faire.**
- Revérifier d'abord le constat C9 de l'audit dans le code.
- L'assistant saute l'étape que le profil ne contient pas ; les personnages tirés au sort se tirent d'après les origines du ruleset.
- Le reste (compétences, dons et défauts, origines) appartient aux tickets des règles sans classes, pas à celui-ci.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Avec un ruleset sans classe, l'assistant se termine sans classe (test).
- [x] Avec le SRD, rien ne change (test).

**Dépend de.** V4-416 ; V5-25 (backlog V5, thème 4, les règles sans classes).

**Ce qui a été fait** (31 décembre 2026, avec V5-25 et V5-23)
- Constat C9 revérifié : une classe absente n'empêchait pas de créer, mais restait comptée « à faire » et ses étapes restaient au parcours.
- L'assistant retire du parcours ce que les fiches du monde n'ont pas (`etapesHorsDuJeu`, `lib/ui/cheminCreation.ts`) : la classe, les points de vie et les sorts de classe ; les caractéristiques quand des compétences les remplacent ; l'historique quand il n'y en a pas.
- Les personnages tirés au sort sont un par origine (`src/core/rules/personnageNe.ts`, `src/server/services/personnagesNes.ts`) : espèce, foyer, dons, âge, heures, affaires et bourse. La carte montre l'origine et les six meilleures compétences.
- Pas de bouton « Monter de niveau » pour une entité sans classe.

**Limites**
- Choisir son origine, son foyer et ses dons dans l'assistant est V5-26 : d'ici là, qui y crée une entité sans classe la crée sans heures, que le MJ accorde.
- La création contre la vraie base n'a pas été essayée.

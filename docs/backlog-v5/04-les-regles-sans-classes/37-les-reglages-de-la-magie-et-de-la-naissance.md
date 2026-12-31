# ☑ V5-37 — Les réglages des règles sans classes, au registre du début de partie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, la présence de la magie, les dieux, le budget de dons et les heures de départ se règlent au début de partie (§8).

**À faire.**
- Les inscrire au registre de V4-417, dans leurs domaines ; aucun écran à part.
- « Qui canalise » change le maximum de la part des gens qui pratiquent dans chaque ville (2 % aujourd'hui) ; « les dieux » est lu par V5-34.
- Les sorts connus suivent la source du domaine `magie` : pas de réglage à part.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Au cran `reservee`, seule une personne qui a le don Étincelle a une Canalisation (test).
- Le critère « au cran `muets`, aucune Faveur ne se recharge » passe à V5-34 : la Faveur n'existe pas avant lui.
- [x] Une partie déjà créée se lit comme avant (test).

**Dépend de.** V4-417, V5-25, V5-30.

**Ce qui a été fait**
- **Qui canalise** (`src/core/worldgen/canalisation.ts`) : `none`, `reserved`, `learned` (le défaut, le monde d'avant), `common`. Le monde le garde (`canalisation`) et son histoire le lit : la magie d'une ville ne dépasse pas le plafond du cran. La part des gens qui pratiquent suit : personne, un sur mille, comme avant, ou dix fois plus.
- **La naissance** (`src/core/rules/reglagesDeNaissance.ts`) : la partie garde `table_settings.birth` (qui canalise, budget de dons de 0 à 6, heures de départ d'après l'âge ou un total fixé). Une carte née avec un cran l'emporte sur le choix de la partie, puisque son histoire l'a lu.
- **Ce que le monde ferme se lit comme une tare** : sans le don qu'il faut, la Canalisation est plafonnée à zéro sur la fiche, à la naissance et au tirage. Le don se reconnaît à `opens_channeling` sur sa fiche de règle, pas à son nom.
- **Les PNJ aussi** : là où la magie est réservée, qui en vit naît avec le don ; là où elle n'existe pas, personne n'en apprend.
- Les trois réglages sont au registre, fixés à la création : la route des réglages du monde refuse de les changer en jeu. Aucune migration.

**Limites**
- Le réglage « les dieux » et son critère passent à V5-34 : rien ne le lirait aujourd'hui.
- Ils se choisissent par l'import d'un monde ; leur écran est celui du début de partie (V6-22, V6-23).
- Le cran d'une carte se fixe avant de simuler son histoire : le changer sur un monde déjà simulé ne réécrit pas son passé.
- Jamais essayé contre la vraie base.

# ☑ V4-417 — Un registre des réglages de partie et de monde · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une seule liste dit, pour chaque réglage : où il vit, s'il est fixé à la création, son domaine, son étape, son défaut par profil. L'écran de création et le volet « Réglages » la lisent ; un réglage nouveau s'y ajoute en une entrée.

**À faire.**
- `src/core/campaigns/registreDesReglages.ts`, pur : une entrée par réglage de `tableSettings.ts`, `reglagesDuMonde.ts`, de la carte et du temps. Les schémas Zod existants restent la validation (règle 4).
- `defautsDuProfil(profil)` rend le patch de départ ; un réglage dont le domaine est confié aux règles est masqué.
- Ne déplace aucun stockage.

**Sous-tâches Haiku** : vérifier que chaque clé des deux schémas a son entrée.

**Critères d'acceptation**
- [x] Un test échoue si un réglage d'un des schémas n'est pas au registre.
- [x] Le profil SRD donne `langues: rules` et `services: simple` ; le profil sans classes, `langues: peoples` (tests).
- [x] Les défauts hors profil restent ceux d'aujourd'hui (test).

**Dépend de.** V4-416.

**Ce qui a été fait** (31 décembre 2026).
- `src/core/campaigns/registreDesReglages.ts` : une entrée par réglage de table, du monde, de la carte, des peuples et du temps (où il vit, fixé ou non, étape, domaine). Un réglage oublié ne compile pas, et un test le dit aussi.
- `defautsDuProfil` donne les réglages de départ. L'écran « Nouvelle partie » s'en sert pour une carte générée ou importée : avec des règles D&D, les langues sont maintenant celles des règles, et les prix ceux du livre. Changer de jeu de règles remet les langues et les prix à ses défauts, sans toucher aux autres choix.
- Un choix que le jeu de règles ne contient pas n'est plus offert, et le serveur le refuse.
- **Le prix des denrées a son réglage** (`denrees`, demandé par la spec §2) : « celui des règles » ou « selon la rareté ». Il est masqué quand les prix sont confiés aux règles et qu'il les suit. Une partie déjà créée n'en a pas : elle garde ses prix selon la rareté.
- Aucun stockage déplacé, aucune migration.
- **Reste à l'écran de la refonte** (V6-22) : montrer les étapes et les sources elles-mêmes. Le volet « Réglages » en jeu garde sa forme.

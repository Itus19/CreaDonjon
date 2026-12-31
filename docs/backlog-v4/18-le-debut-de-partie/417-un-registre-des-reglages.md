# ☐ V4-417 — Un registre des réglages de partie et de monde · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une seule liste dit, pour chaque réglage : où il vit, s'il est fixé à la création, son domaine, son étape, son défaut par profil. L'écran de création et le volet « Réglages » la lisent ; un réglage nouveau s'y ajoute en une entrée.

**À faire.**
- `src/core/campaigns/registreDesReglages.ts`, pur : une entrée par réglage de `tableSettings.ts`, `reglagesDuMonde.ts`, de la carte et du temps. Les schémas Zod existants restent la validation (règle 4).
- `defautsDuProfil(profil)` rend le patch de départ ; un réglage dont le domaine est confié aux règles est masqué.
- Ne déplace aucun stockage.

**Sous-tâches Haiku** : vérifier que chaque clé des deux schémas a son entrée.

**Critères d'acceptation**
- [ ] Un test échoue si un réglage d'un des schémas n'est pas au registre.
- [ ] Le profil SRD donne `langues: rules` et `services: simple` ; le profil sans classes, `langues: peoples` (tests).
- [ ] Les défauts hors profil restent ceux d'aujourd'hui (test).

**Dépend de.** V4-416.

**Ce qui a été fait** (à remplir à la clôture).

---
paths:
  - "src/core/**"
---

# Noyau pur (`src/core`)

Chargé quand la session touche `src/core/` (V3.2-152). Règles absolues 7, 16, 19 et 23 de `CLAUDE.md`.

- **Tests d'abord.** Ils s'exécutent en millisecondes : `npx vitest run <fichier>` ou `npm run test:core`.
- Rien de `next`, `react`, `@supabase` ni d'aucune bibliothèque réseau : une règle ESLint le vérifie.
- **Règle jouable** (actions, effets, briques) : `docs/etude-regles-jouables.md`, à la section de la brique concernée.
- **Formules** : uniquement le parser fermé de `src/core/formula` (ADR 0004).
- **Une couche de l'histoire du monde** (`worldgen/history/sim`) : `npm run test:lent` avant de fusionner (40 s). Il joue les fourchettes de réglage sur une vraie carte. Un écart se corrige, ou la fourchette se relève en disant pourquoi.
- **Moteur du solo** (`solo`, `intrigues`, `worldgen`, `psyche`, `weather`…) : `docs/adr/0104-le-cap-du-mode-solo.md` avant de concevoir, puis la spec du sous-système dans `specs/` (le nom du fichier dit le sujet).

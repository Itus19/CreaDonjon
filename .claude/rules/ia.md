---
paths:
  - "src/server/ai/**"
  - "src/core/ai/**"
---

# IA et prompts

Chargé quand la session touche `src/server/ai/` ou `src/core/ai/` (V3.2-152). Règles absolues 8 à 13 de `CLAUDE.md`.

- **Avant tout ticket du solo, du moteur de jeu ou des prompts** : `docs/adr/0104-le-cap-du-mode-solo.md`. Un ticket qui s'en écarte s'arrête et demande.
- Fournisseurs d'IA et cible locale : `specs/cible-locale-et-ia.md` (ADR 0108 pour les fournisseurs par compte).
- Moteur de jeu (déclencheurs, économie d'action, scène) : `specs/moteur-de-jeu.md`, à la section concernée.
- Un ticket « avec modèle IA » exige un fournisseur joignable pour vérifier ; s'il ne l'est pas, dis-le au lieu de conclure.

---
paths:
  - "app/api/**"
  - "app/**/actions.ts"
  - "app/**/*Actions.ts"
  - "src/server/services/**"
  - "proxy.ts"
  - "next.config.ts"
  - "vercel.json"
---

# Routes, actions serveur, services

Chargé quand la session touche une route `/api`, une action serveur, un service ou la configuration du serveur (V3.2-152). Règles absolues 1 à 6 et 20 de `CLAUDE.md`.

- **Liste de contrôle** : `docs/SECURITE.md` §2, à cocher pour toute route, action, compte ou variable d'environnement ; dis dans le compte rendu ce que tu as coché. Le reste de `SECURITE.md` seulement si le ticket porte sur ce sujet (secrets §4, en-têtes §5, dépendances §6).
- **Quotas** : un nouveau chargement, une route, un sondage, du temps réel ou des images lisent `docs/QUOTAS.md` §2 (réflexes Q1 à Q7) et disent ce qu'ils consomment.
- **Route lue par un écran** : `docs/CABLAGE.md` §4.
- **Ciblage, signatures du moteur** : `docs/CLE-MOTEUR.md` avant d'y toucher.
- Entrée validée par Zod, sans exception (règle 4) ; visibilité résolue avant l'envoi (règle 5).

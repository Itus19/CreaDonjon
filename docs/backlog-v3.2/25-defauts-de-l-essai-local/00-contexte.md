# Backlog V3.2 — 25. Les défauts de l'essai local

Quatre défauts vus en passant pendant l'essai V4-8 du 7 décembre (`docs/backlog-v4/02-la-base-sur-le-poste/08-essayer-la-base-locale-avec-l-ia-locale.md`) : app en mode développement, base locale neuve sous Docker, sur la Surface, mémoire presque pleine. L'auteur a demandé, le 8 décembre, d'en faire des tickets et de les corriger.

## Ce qui a changé depuis l'essai

L'essai précède les PR 245, 248, 250, 251 et 252 (fiche calculée une fois, l'ouverture porte la fiche, le résultat avant le récit, le DD de la chose visée, l'après-tour en parallèle). Chaque défaut a donc été relu dans `master` du 8 décembre avant d'être corrigé. La base locale n'a pas pu être remontée pour les rejouer (le registre d'images Docker refusait les téléchargements depuis l'environnement de Claude) : les causes sont établies à la lecture du code, et chaque correctif est tenu par un test.

## Les règles qui tiennent

- Règle 4 : rien ne change dans la validation Zod des routes.
- `docs/CABLAGE.md` C7 : la double vérification de session (middleware, puis la route) reste ; seule la forme du refus change pour `/api/*`.
- Aucun nouveau chargement, aucun sondage (`docs/QUOTAS.md` Q2).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-278](278-le-recit-d-un-jet-ne-repond-plus-404.md) | ☐ | Opus | sans | Le récit d'un jet ne répond plus 404 sans dire pourquoi |
| [V3.2-279](279-le-de-de-la-pastille-sans-erreur-d-hydratation.md) | ☑ | Sonnet | sans | Le dé de la pastille ne fait plus d'erreur d'hydratation |
| [V3.2-280](280-une-route-d-api-sans-session-repond-401.md) | ☑ | Opus | sans | Une route d'API sans session répond 401, plus une page HTML |
| [V3.2-281](281-la-fiche-n-affiche-plus-0-sur-0-pv.md) | ☑ | Sonnet | sans | La fiche n'affiche plus 0/0 PV avant la première action |

# Backlog V4 — 1. Le poste et l'installateur

Un exécutable installe l'app sur l'ordinateur du MJ, ouvre le jeu dans sa fenêtre et se met à jour ; en ligne ne restent que la base et le portail des joueurs (ADR 0142). L'app installée parle d'abord à la base en ligne : c'est « la solution B », choisie par l'auteur le 7 décembre pour préparer la base sur le poste.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- **Le poste ne contient aucun secret du serveur** (règles absolues 1 et 2) : seulement l'adresse de la base et sa clé publique.
- **Une seule base de code** : le poste et le portail sont la même app. Pas de second client, pas de moteur dupliqué.
- **Electron** pour l'enrobage (choix de l'auteur). Toute autre dépendance se demande (`docs/SECURITE.md` §6).
- Les joueurs restent dans leur navigateur ; le portail se comporte comme avant.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-1](01-concevoir-l-installateur.md) | ☑ | Fable | sans | Concevoir l'app installée sur le poste du MJ : ADR et tickets |
| [V4-2](02-vercel-ne-deploie-que-la-version-publiee.md) | ☐ | Sonnet | sans | Vercel ne déploie plus que la version publiée |
| [V4-3](03-l-ia-locale-en-mode-production-local.md) | ☐ | Opus | **avec** | L'IA locale acceptée quand l'app tourne en production sur la machine |
| [V4-4](04-le-poste-tourne-sans-secret-du-serveur.md) | ☐ | Opus | **avec** | L'app tourne sur un poste sans aucun secret du serveur |
| [V4-5](05-un-executable-de-lancement.md) | ☐ | Opus | sans | Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre |
| [V4-6](06-le-lanceur-se-met-a-jour.md) | ☐ | Opus | sans | L'app installée vérifie les mises à jour et les installe |
| [V4-7](07-telecharger-l-app-depuis-le-portail.md) | ☐ | Sonnet | sans | Télécharger l'app depuis le portail |

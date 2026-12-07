# Backlog V4 — L'app sur le poste

**Version :** 1.0 — 7 décembre 2026
**Ouvert à la demande de l'auteur** (fil « Préparer la sauvegarde de partie solo ») : transformer l'app en un programme installé sur l'ordinateur du MJ est « une version à part entière ». Ce backlog réunit donc tous les tickets de ce changement, sortis du backlog V3.2 où ils étaient nés le même jour.

**Le nom.** « V4 » désigne ici **l'app sur le poste**. Deux documents plus anciens emploient le même mot pour autre chose, et gardent leur sens propre : `docs/PDD.md` (« V4, Collaboration et immersion ») et `specs/generation-du-monde.md` (« V4 Simulation », dont les tickets vivent dans le backlog V3.2). Quand on dit « un ticket V4 », c'est un ticket de ce fichier.

**Avant tout ticket V4, lis `specs/app-sur-le-poste.md`** : les sections 2, 3 et 9, puis la consigne de ton ticket en section 8. Fable coordonne la V4 (ordre, lignes directrices, relecture des PR contre la grille de la section 9).

## La cible

Un exécutable installe l'app sur l'ordinateur du MJ, l'ouvre dans sa propre fenêtre et vérifie les mises à jour. En ligne ne restent que la base de données et le portail des joueurs, avec le wiki ; les joueurs restent dans leur navigateur. L'app se télécharge depuis le portail. À terme, le solo et la préparation marchent hors ligne, avec une base sur le poste.

Décisions : ADR 0140 (la sauvegarde de partie en un fichier, la plus récente gagne), ADR 0141 (le wiki de la table hors ligne, comparaison bloc par bloc et arbitrage), ADR 0142 (l'app s'installe sur le poste ; Electron). Étude : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

Ce qui reste dans la V3.2 : la sauvegarde de partie en un fichier (V3.2-236 à 240), déjà en grande partie codée, dont la V4 se sert.

## Ordre recommandé

**Décision de l'auteur (7 décembre au soir) : on finit d'abord les tickets ouverts des backlogs précédents.** De la V4, seul **V4-2** part maintenant. V4-3, V4-4, V4-5 et la suite attendent que le travail ouvert de la V3.2 soit terminé : le passage au poste touche la connexion et la façon dont l'app parle à la base, autant le faire sur une app stable. L'essai V4-8, déjà commencé, peut se conclure sans attendre.

1. **V4-2** tout de suite : Vercel ne déploie plus que la version publiée (la limite de 100 déploiements par jour a été atteinte le 7 décembre).
2. **L'installateur relié à la base en ligne** (« solution B ») : V4-3, V4-4, V4-5, puis V4-6 et V4-7.
3. **Chiffrer la base sur le poste** : V4-8 (essai Docker, à conclure) et V4-9 (essai sans Docker), qui décident de la suite.
4. **La base sur le poste** (« solution C ») : V4-10, V4-11, V4-12 chez l'auteur avec Docker ; les tickets de la base embarquée s'écriront d'après V4-9. Puis V4-13, l'échange des sauvegardes.
5. **V4-14**, le wiki de la table hors ligne, en dernier.

## Où trouver un ticket

| Dossier | Contenu |
|---|---|
| [`01-le-poste-et-l-installateur/`](backlog-v4/01-le-poste-et-l-installateur/00-contexte.md) | L'app installée : sans secret du serveur, l'installateur, les mises à jour, le téléchargement, Vercel sans aperçus (V4-1 à 7) |
| [`02-la-base-sur-le-poste/`](backlog-v4/02-la-base-sur-le-poste/00-contexte.md) | Le hors ligne : les essais, une base neuve qui se monte, le lanceur avec Docker, l'échange des sauvegardes (V4-8 à 13) |
| [`03-le-wiki-hors-ligne/`](backlog-v4/03-le-wiki-hors-ligne/00-contexte.md) | Le wiki de la table hors ligne, avec arbitrage (V4-14) |

Même format que la V3.2 : ce fichier est l'index, chaque ticket a son fichier (gabarit `docs/backlog-v3.2/00-gabarit-ticket.md`). Pour lire un ticket : `npm run ticket -- V4-5`. **État** : ☑ terminé, ☐ il reste du travail. **Claude** : le modèle conseillé (Fable ne rédige que la documentation). **IA du jeu** : s'il faut un modèle d'IA joignable pour vérifier.

## Tickets

| Ticket | État | Claude | IA du jeu | Titre | Ancien numéro |
|---|---|---|---|---|---|
| [V4-1](backlog-v4/01-le-poste-et-l-installateur/01-concevoir-l-installateur.md) | ☑ | Fable | sans | Concevoir l'app installée sur le poste du MJ : ADR et tickets | V3.2-253 |
| [V4-2](backlog-v4/01-le-poste-et-l-installateur/02-vercel-ne-deploie-que-la-version-publiee.md) | ☐ | Sonnet | sans | Vercel ne déploie plus que la version publiée | V3.2-257 |
| [V4-3](backlog-v4/01-le-poste-et-l-installateur/03-l-ia-locale-en-mode-production-local.md) | ☐ | Opus | **avec** | L'IA locale acceptée quand l'app tourne en production sur la machine | V3.2-249 |
| [V4-4](backlog-v4/01-le-poste-et-l-installateur/04-le-poste-tourne-sans-secret-du-serveur.md) | ☐ | Opus | **avec** | L'app tourne sur un poste sans aucun secret du serveur | V3.2-254 |
| [V4-5](backlog-v4/01-le-poste-et-l-installateur/05-un-executable-de-lancement.md) | ☐ | Opus | sans | Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre | V3.2-251 |
| [V4-6](backlog-v4/01-le-poste-et-l-installateur/06-le-lanceur-se-met-a-jour.md) | ☐ | Opus | sans | L'app installée vérifie les mises à jour et les installe | V3.2-255 |
| [V4-7](backlog-v4/01-le-poste-et-l-installateur/07-telecharger-l-app-depuis-le-portail.md) | ☐ | Sonnet | sans | Télécharger l'app depuis le portail | V3.2-256 |
| [V4-8](backlog-v4/02-la-base-sur-le-poste/08-essayer-la-base-locale-avec-l-ia-locale.md) | ☐ | Sonnet | **avec** | Essayer la base locale avec l'IA locale allumée | V3.2-241 |
| [V4-9](backlog-v4/02-la-base-sur-le-poste/09-essayer-la-base-sans-docker.md) | ☐ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite | V3.2-258 |
| [V4-10](backlog-v4/02-la-base-sur-le-poste/10-une-base-neuve-se-monte-sans-retouche.md) | ☐ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro | V3.2-247 |
| [V4-11](backlog-v4/02-la-base-sur-le-poste/11-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☐ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve | V3.2-248 |
| [V4-12](backlog-v4/02-la-base-sur-le-poste/12-le-lanceur-local-complet.md) | ☐ | Sonnet | sans | Un double-clic lance le jeu en local : base, app et fenêtre de jeu | V3.2-250 |
| [V4-13](backlog-v4/02-la-base-sur-le-poste/13-la-sauvegarde-la-plus-recente-gagne.md) | ☐ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne | V3.2-242 |
| [V4-14](backlog-v4/03-le-wiki-hors-ligne/14-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☐ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets | V3.2-252 |

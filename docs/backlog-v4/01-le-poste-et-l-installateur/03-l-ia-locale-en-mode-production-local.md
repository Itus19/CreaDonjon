# ☐ V4-3 — L'IA locale acceptée quand l'app tourne en production sur la machine · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-249

**Objectif.** `adressesPriveesAutorisees()` (`src/server/ai/resolveProvider.ts`) n'accepte une adresse privée, comme celle de LM Studio, que hors production. Jouer en local oblige donc au mode développement : 1,4 Go de mémoire pour Node contre 0,3 Go en production, et jusqu'à une minute à la première ouverture de chaque page (mesures du 7 décembre, V4-8). Une fois le ticket fait, l'app lancée en production sur la machine parle à l'IA locale.

**À faire.**
- Une variable d'environnement **serveur uniquement** (jamais `NEXT_PUBLIC_`, règle 1), par exemple `AI_ALLOW_PRIVATE_ADDRESSES=1`, lue par `adressesPriveesAutorisees()`. Absente par défaut ; jamais posée sur Vercel.
- C'est une barrière contre les requêtes du serveur vers un réseau privé : liste de contrôle de `docs/SECURITE.md` §2 et §4, et une ligne dans `docs/SECURITE.md` qui dit pourquoi elle ne doit pas exister en ligne. Un test : sans la variable, production refuse toujours.
- `.env.example` et `docs/LANCER-EN-LOCAL.md` mis à jour.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [ ] Sous `next start` avec la variable, un tour solo est narré par LM Studio (vérification à la main).
- [ ] Sous `next start` sans la variable, l'adresse privée est refusée (test).
- [ ] La variable n'apparaît dans aucun fichier client.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).

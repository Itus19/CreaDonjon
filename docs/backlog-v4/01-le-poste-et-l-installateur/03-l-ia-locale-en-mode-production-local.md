# ☑ V4-3 — L'IA locale acceptée quand l'app tourne en production sur la machine · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-249

**Objectif.** `adressesPriveesAutorisees()` (`src/server/ai/resolveProvider.ts`) n'accepte une adresse privée, comme celle de LM Studio, que hors production. Jouer en local oblige donc au mode développement : 1,4 Go de mémoire pour Node contre 0,3 Go en production, et jusqu'à une minute à la première ouverture de chaque page (mesures du 7 décembre, V4-8). Une fois le ticket fait, l'app lancée en production sur la machine parle à l'IA locale.

**À faire.**
- Une variable d'environnement **serveur uniquement** (jamais `NEXT_PUBLIC_`, règle 1), par exemple `AI_ALLOW_PRIVATE_ADDRESSES=1`, lue par `adressesPriveesAutorisees()`. Absente par défaut ; jamais posée sur Vercel.
- C'est une barrière contre les requêtes du serveur vers un réseau privé : liste de contrôle de `docs/SECURITE.md` §2 et §4, et une ligne dans `docs/SECURITE.md` qui dit pourquoi elle ne doit pas exister en ligne. Un test : sans la variable, production refuse toujours.
- `.env.example` et `docs/LANCER-EN-LOCAL.md` mis à jour.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [ ] Sous `next start` avec la variable, un tour solo est narré par LM Studio (vérification à la main, reportée aux « Vérifications de l'auteur » de `docs/BACKLOG_V4.md`).
- [x] Sous `next start` sans la variable, l'adresse privée est refusée (test).
- [x] La variable n'apparaît dans aucun fichier client.

**Dépend de.** Rien.

**Ce qui a été fait** (22 décembre 2026).
- `adressesPriveesAutorisees()` (`src/server/ai/resolveProvider.ts`) : toujours vrai hors production ; en production, vrai seulement si `AI_ALLOW_PRIVATE_ADDRESSES` vaut exactement `1`, et jamais quand `VERCEL` est posé (une erreur de réglage du tableau de bord ne suffit pas à ouvrir la porte). La fonction sert aux deux moments, à l'enregistrement de l'adresse (`aiProviders.ts`) et avant chaque appel.
- Test `resolveProvider.adressesPrivees.test.ts` : production sans variable refuse `http://localhost:1235/v1` ; `1` l'accepte ; `0`, `true`, vide refusent ; Vercel refuse ; et la variable ouvre aussi `169.254.169.254`, d'où « jamais en ligne ».
- La variable n'est lue que dans un module `server-only` ; `npm run verifier:secrets` cherche désormais son nom dans `.next/static` (avec `AI_SECRETS_KEY` et `AI_LOCAL_API_KEY`, qui manquaient à la liste).
- `docs/SECURITE.md` §4 (ligne du tableau, exception à la SSRF), `.env.example`, `docs/LANCER-EN-LOCAL.md` (section « Jouer en mode production »). Le script `lancer-en-local.bat` lance toujours `npm run dev` : le passage en production est l'affaire de l'installateur (V4-5).
- Reste la vérification à la main sous `next start` avec LM Studio.

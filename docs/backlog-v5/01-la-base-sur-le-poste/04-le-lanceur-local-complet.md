# — V5-4 — Un double-clic lance le jeu en local : base, app et fenêtre de jeu · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-250, puis V4-12

**Remplacé le 1er janvier 2027** par V5-66 et la suite du thème : l'auteur a choisi la base embarquée dans l'installateur, sans Docker.

**Objectif.** Aujourd'hui `lancer-en-local.bat` lance l'app en mode développement contre la base en ligne, dans le navigateur habituel. Une fois le ticket fait, un double-clic démarre tout ce qu'il faut pour jouer sur la machine, dans une fenêtre seule, le navigateur fermé.

**À faire.**
- Étendre `scripts/windows/lancer-en-local.bat` (ou un second script à côté, pour garder l'ancien) : démarrer Docker Desktop s'il est arrêté et attendre qu'il réponde ; `supabase start` ; appliquer les migrations manquantes **sans** vider la base (`supabase migration up`, jamais `db reset` sur une base qui contient des parties) ; construire l'app si le code a changé, puis `next start` avec les adresses et clés locales en variables d'environnement, sans toucher à `.env.local` ; ouvrir une fenêtre Edge « application » (`msedge --app=http://localhost:3000`).
- À la première fois seulement : charger les règles du SRD et les données de V5-3.
- Un second script, ou la fermeture de la fenêtre, arrête l'app, `supabase stop` (les données sont gardées) et laisse Docker à l'auteur.
- Erreur connue à expliquer dans `docs/LANCER-EN-LOCAL.md` : Docker qui refuse de démarrer sur `sailor-ingest.sock` se règle en vidant `%LOCALAPPDATA%\Docker\run`.
- Dire dans la doc ce que chaque pièce prend en mémoire (tableau de V4-8).
- Jamais `--linked`, jamais les clés du projet en ligne dans ce script.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur la machine de l'auteur, Docker arrêté, un double-clic mène à la fenêtre de jeu sans autre geste.
- [ ] Une partie créée la veille est toujours là après un nouveau lancement et une migration nouvelle.
- [ ] `.env.local` et la base en ligne ne sont pas touchés.

**Dépend de.** V5-2, V5-3, V4-3.

**Ce qui a été fait** (à remplir à la clôture).

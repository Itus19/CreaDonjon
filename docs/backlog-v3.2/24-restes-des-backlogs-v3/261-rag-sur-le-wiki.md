# ☐ V3.2-261 — RAG sur le wiki : indexer, chercher, encadrer ce qui entre dans le prompt · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** La recherche sémantique doit remonter les pages utiles au récit sans jamais sortir un bloc MJ vers un joueur. Les tables `chunks` et `embedding_queue` existent déjà (migration rag, `SCHEMA.md` §17) mais aucun code ne les lit ni ne les écrit. Reprend V3-E2.

**À faire.**
- Reprise de : V3-E2 (backlog-v3/05-memoire.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un test d'intégration montre qu'un bloc MJ n'arrive jamais à un joueur.

**Dépend de.** V3.2-260.

**Ce qui a été fait** (à remplir à la clôture). Date et PR ; fichiers principaux ; comment chaque critère est vérifié ; écarts et ce qui reste.

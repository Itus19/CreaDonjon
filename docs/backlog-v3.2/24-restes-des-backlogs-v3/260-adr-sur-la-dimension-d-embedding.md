# ☑ V3.2-260 — Figer la dimension d'embedding : ADR avant toute indexation · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Le RAG sur le wiki engage le schéma : la dimension d'embedding ne se change pas après la première indexation. Une décision écrite doit précéder la moindre ligne. Reprend V3-E2.

**À faire.**
- Reprise de : V3-E2 (backlog-v3/05-memoire.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'ADR est acceptée avant toute écriture dans `chunks`.

**Dépend de.** rien.

**Ce qui a été fait.** 7 décembre 2026, branche `claude/project-thread-56nbo7`. [ADR 0143](../../adr/0143-la-dimension-des-embeddings.md) : 1024 dimensions, `bge-m3` en local, un modèle par monde, vecteur d'une autre taille refusé. Choix de l'auteur sur carte de décision avant tout code de V3.2-261. `specs/cible-locale-et-ia.md` §2.2 y renvoie.

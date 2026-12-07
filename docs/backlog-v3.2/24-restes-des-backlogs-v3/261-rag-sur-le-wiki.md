# ☑ V3.2-261 — RAG sur le wiki : indexer, chercher, encadrer ce qui entre dans le prompt · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** La recherche sémantique doit remonter les pages utiles au récit sans jamais sortir un bloc MJ vers un joueur. Les tables `chunks` et `embedding_queue` existent déjà (migration rag, `SCHEMA.md` §17) mais aucun code ne les lit ni ne les écrit. Reprend V3-E2.

**À faire.**
- Reprise de : V3-E2 (backlog-v3/05-memoire.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un test d'intégration montre qu'un bloc MJ n'arrive jamais à un joueur (`wikiSearch.integration.test.ts`, 5 tests passés sur la vraie base le 7 décembre, migration appliquée par l'auteur).

**Dépend de.** V3.2-260.

**Ce qui a été fait.** 7 décembre 2026, branche `claude/project-thread-56nbo7`. Règles 5, 10, 11, 12, 13 ; ADR 0117, 0122, 0143.
- Noyau : `src/core/rag/chunks.ts` (découpage, visibilité commune bloc et paragraphe, filtre par lecteur, part du prompt bornée et encadrée), `src/core/ai/embeddingChoice.ts` (le modèle d'embedding reconnu à son nom). Tests d'abord.
- Base : migration `20261208120000_rag_du_wiki.sql` (écriture de l'index réservée aux administrateurs du monde, déclencheur vers la file, `match_chunks`). SCHEMA §17 à jour.
- Serveur : `src/server/repos/chunks.ts`, `src/server/services/wikiIndex.ts` (synchronisation sans IA), `src/server/ai/wikiSearch.ts` (pas d'indexation, recherche). Le tour solo reçoit au plus 1 500 caractères de passages connus du joueur (`wiki-pertinent`), et indexe un lot après sa réponse.
- Critère : `src/server/ai/wikiSearch.integration.test.ts` (joueur, lecteur joueur lu par le MJ, lecture directe de `chunks`, écriture refusée). Passé sur la vraie base le 7 décembre, après la migration.
- Écarts : pas de colonnes de choix du modèle d'embedding (reconnu à son nom, ADR 0143 §4) ; pas de repli plein texte (§5). Reste : un choix du modèle d'embedding à l'écran (avec esquisses), si l'auteur le veut.

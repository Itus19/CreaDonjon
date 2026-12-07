# 0143 — La dimension des embeddings : 1024, un modèle par monde

**Date :** 2026-12-07
**Statut :** proposée (V3.2-260), en attente du choix de l'auteur. Aucune ligne n'est écrite dans `chunks` avant son acceptation.

## Contexte

Le RAG sur le wiki (V3.2-261) range un vecteur par chunk dans `chunks.embedding vector(1024)` (migration `20260730120004_rag`, `SCHEMA.md` §17). La dimension se choisit une fois : l'index HNSW exige une colonne de taille fixe, et des vecteurs de deux modèles différents ne se comparent pas, même de même taille. `1024` avait été choisi pour Voyage, un service distant ; or l'IA du projet tourne surtout en local (LM Studio sur le poste de l'auteur, ADR 0108), et l'app va s'installer sur ce poste (ADR 0142). Le wiki est en français : un modèle surtout anglais retrouverait mal les passages.

## Options

1. **Garder `vector(1024)`**, avec un modèle local multilingue de cette taille : `bge-m3` (licence MIT, environ 570 M de paramètres, 8 192 jetons de contexte) ou `Qwen3-Embedding-0.6B` (Apache 2.0). Les services distants restent possibles : `mistral-embed` et Voyage sortent 1024, et ceux qui acceptent le paramètre `dimensions` (OpenAI `text-embedding-3-*`, Gemini) peuvent le faire.
2. **Passer à `vector(768)`** pour `nomic-embed-text`, livré avec LM Studio. La colonne est vide, donc la migration est sans risque, mais le modèle est surtout anglais et on perd Mistral et Voyage.
3. **Une colonne sans taille** (`vector` nu) : plus d'index HNSW possible, chaque recherche lit toute la table. Écartée.

## Décision (proposée)

Option 1.

1. **La dimension reste 1024.** Aucune migration sur `chunks`. Modèle de référence : **`bge-m3`**, chargé dans LM Studio à côté du modèle de récit.
2. **Un vecteur d'une autre taille est refusé**, jamais tronqué ni complété : l'appel échoue, il est journalisé (`ai_usage_log`, règle 13) et le chunk reste dans `embedding_queue`. Aux services qui le permettent, on demande `dimensions: 1024`.
3. **Un modèle par monde.** `chunks.embedding_model` dit quel modèle a produit chaque vecteur. La recherche ne compare qu'avec les vecteurs du modèle qui a encodé la question ; changer de modèle, c'est réindexer le monde (la colonne permet aux deux de cohabiter pendant ce temps).
4. **Le modèle d'embedding se choisit par compte**, à côté du couple qui sert au récit : un modèle de récit ne sait pas encoder. Cela ajoute deux colonnes à `ai_provider_choices` (`embedding_provider_id`, `embedding_model`), sous la même RLS (V3.2-261).
5. **Sans modèle d'embedding joignable, rien ne casse** : la recherche retombe sur la recherche plein texte existante (`search_fr`). C'est le cas du site hébergé, qui ne joint pas le poste de l'auteur.

## Conséquences

- Le schéma de `chunks` ne bouge pas ; V3.2-261 écrit l'indexation, la file et la recherche, avec la visibilité recopiée sur chaque chunk (règles 5 et 11).
- La vérification de `bge-m3` dans LM Studio sur la Surface va au bloc de vérifications de fin du backlog V4.
- `specs/cible-locale-et-ia.md` §2.2 renvoie à cette ADR.

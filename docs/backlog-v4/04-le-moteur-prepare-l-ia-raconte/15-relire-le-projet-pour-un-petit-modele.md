# ☑ V4-15 — Relire le projet pour un petit modèle local : note, ADR et tickets · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Avant de démarrer la V4, l'auteur a demandé (8 décembre) une relecture du projet d'après sa cible : le plus petit modèle local non censuré possible, un moteur qui porte les données et la simulation, une IA qui ne fait que raconter. Qwen3 30B-A3B ne se charge pas sur sa Surface, et `gemma-4-e4b` dépasse 45 s à chaque appel (V4-8).

**À faire.**
- Inventorier chaque endroit où l'IA décide ou produit encore de la donnée, et dire ce que le moteur reprend.
- Dire ce qu'un modèle de 3 à 4 milliards de paramètres exige (prompt, sortie, délais, mémoire).
- Relire le backlog V4 et les ADR 0140 à 0147 ; proposer les tickets manquants, dans ce backlog.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une note courte, avec les choix à trancher : `docs/audit/2026-12-08-petit-modele-local.md`.
- [x] Une décision proposée : ADR 0148.
- [x] Des tickets, un fichier chacun, avec leur modèle Claude : V4-16 à V4-28.

**Dépend de.** Rien.

**Ce qui a été fait** (8 décembre 2026). Documentation seule. Treize fichiers de `src/server/ai/` appellent un modèle, dont un ancien essai (`spikeSolo.ts`) ; le seul qui bloque est le récit du tour (`solo_turn`), qui porte 28 champs de données en plus du texte. Les tailles et vitesses de la note sont des estimations d'après le code et les mesures du 7 décembre : V4-16 les mesure. `specs/app-sur-le-poste.md` (§6, §8) et le ticket V4-9 ont reçu un renvoi. Reste à l'auteur : accepter ou non l'ADR 0148 et trancher les cinq choix du §4 de la note.

# ☑ V3.2-236 — Concevoir la sauvegarde de partie : étude, ADR et tickets · `S` · sans modèle IA · Modèle conseillé : Fable (documentation seule)

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** L'auteur veut jouer le solo sur sa machine et ne demander à l'app en ligne que de garder de quoi reprendre une partie (fil du 7 décembre). Avant tout code, il faut savoir ce que cela change, ce qui existe déjà et dans quel ordre le construire.

**À faire.**
- Étudier les options (rester comme aujourd'hui, base locale avec sauvegarde échangée, base embarquée, enrobage de bureau, appel de l'IA par le navigateur).
- Écrire l'ADR et les tickets du premier lot.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une étude lisible par l'auteur, avec une recommandation.
- [x] Un ADR accepté et des tickets au format habituel.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026. Étude : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e. Choix de l'auteur : la sauvegarde d'abord, puis l'essai de la base locale ; la sauvegarde la plus récente gagne. ADR 0140, tickets V3.2-237 à 242, note au §6 de `specs/cible-locale-et-ia.md`. Aucun code.

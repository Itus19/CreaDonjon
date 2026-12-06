# ☑ V3.2-89 — Un monde à soi pour chaque partie solo · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Décision de l'auteur (26 novembre) : chaque partie a son monde et son wiki. Ce qu'une partie découvre, tue ou invente ne touche jamais une autre partie.
- Une nouvelle partie part d'un **monde source** : un monde vierge, un monde de l'auteur (Anteau, par exemple), ou une carte importée (V3.2-92). Le monde source est **copié** (`duplicateWorld`, ADR 0058), jamais joué en place.
- La copie garde la trace de sa source, comme la copie d'un ruleset (ADR 0106), sans propagation : un changement du monde source ne descend pas dans une partie en cours.
- Débloque les suites de l'écran de fin marquées « Bientôt » (V3.2-78, points 4 à 6) : un nouveau personnage dans le même monde, un héritier ou une héritière, reprendre un compagnon. Ce ticket ne les code pas : il rend leur périmètre sûr.

**À trancher avant de coder (ADR 0126)** : ce que la copie emporte (wiki entier, ou wiki sans les fiches de PJ et sans le journal), son coût sur le plan gratuit (`docs/QUOTAS.md` : une copie d'un gros monde à chaque partie remplit les 500 Mo de la base), et si une partie finie peut se supprimer pour faire de la place.

**Critères d'acceptation**
- [x] ADR 0126 écrit et accepté par l'auteur.
- [x] Deux parties lancées depuis le même monde source : un PNJ tué dans l'une vit toujours dans l'autre.
- [x] La taille d'une copie d'Anteau est mesurée et notée dans `docs/QUOTAS.md`.

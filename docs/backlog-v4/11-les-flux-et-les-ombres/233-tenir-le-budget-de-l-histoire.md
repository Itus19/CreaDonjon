# ☐ V4-233 — Tenir le budget de l'histoire : catastrophes, récoltes, population et politique · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le banc de cohérence (V4-223) chronomètre chaque couche sur Anteau, 2 000 ans, moteur chaud. Dans le conteneur de Claude (21 décembre, deux passages), quatre couches dépassent le budget de `specs/histoire-du-monde.md` §12.9 : catastrophes 270 à 380 ms, récoltes 320 à 490 ms, population 640 à 980 ms (150 ms chacune), politique, guerres et convergence 430 à 600 ms (400 ms) ; le tout 1,9 à 2,8 s (1,5 s ; la limite de la §9 reste 3 s). Les couches nouvelles du thème 11 ajouteront jusqu'à 120 ms.

**À faire.**
- D'abord mesurer sur un portable ordinaire (vérification de l'auteur, en fin de backlog) : le conteneur est partagé et lent. Si le budget tient là, le ticket se ferme sur la mesure.
- Sinon, chercher dans les couches en faute ce qui alloue ou trie dans le pas annuel (§12.2) : `filter`, `[...]`, `new Set` par an. Le banc relève aussi le temps avant et après.

**Critères d'acceptation**
- [ ] Sur un portable ordinaire, les lignes `temps_*` du banc sont toutes dans leur budget.
- [ ] Même monde, même graine : même journal qu'avant (test).

**Dépend de.** V4-223.

**Ce qui a été fait** (à remplir à la clôture).

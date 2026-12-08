# ☐ V4-29 — Comprendre une intention originale avec un petit modèle : essai, puis ADR · `M` · **avec modèle IA** · Modèle conseillé : Opus (essai ; ADR : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Avec une IA qui ne fait que conter, une action inattendue (« je fais semblant de m'évanouir pour attirer le garde ») n'est comprise que si le lexique la lit. L'auteur veut garder cette liberté avec le plus petit modèle possible (8 décembre). Une fois le ticket fait, on sait laquelle des techniques de la note V4-15 §5 tient sur la Surface, et une ADR dit comment une intention originale se joue.

**À faire.**
- Un corpus de cent phrases originales en français, rangées à la main : approche, cible, but, risque. Il s'ajoute à `src/core/ai/checkClassifyCorpus.ts`.
- Essai A, **le modèle traduit** : un appel court, sortie contrainte par une grammaire sur un vocabulaire fermé (approche, cible parmi ce qui est à portée, but, risque). Mesurer sur la Surface la justesse, le temps, et la taille du prompt, avec le modèle recommandé par V4-16.
- Essai B, **rapprocher par le sens** : un petit modèle d'embeddings et les exemples du corpus, la plus proche gagne. Mêmes mesures, plus la mémoire (à lire avec V4-27).
- Dire ce que le moteur fait d'une intention traduite : une **résolution générique** (approche + but + risque, puis une issue tirée d'une table de conséquences selon la scène), avec les chiffres de D&D 2024 (règle 8). Proposer la table, sans la coder.
- Le modèle ne décide jamais : il range dans une liste fermée, le moteur tranche (ADR 0113, ADR 0145). Aucune dépendance ajoutée sans demande.
- Rendre une ADR proposée et, si l'auteur l'accepte, les tickets de code.

**Sous-tâches Haiku** : mettre les mesures en tableau.

**Critères d'acceptation**
- [ ] La justesse et le temps de A et de B sur le corpus, dans ce ticket.
- [ ] Une table de conséquences proposée, avec dix exemples joués à la main.
- [ ] Une ADR proposée, soumise à l'auteur.

**Dépend de.** V4-16.

**Ce qui a été fait** (à remplir à la clôture).

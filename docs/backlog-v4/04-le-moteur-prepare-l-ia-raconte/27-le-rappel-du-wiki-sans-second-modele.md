# ☐ V4-27 — Le rappel du wiki tient-il à côté du modèle de récit ? Essai, puis décision · `M` · **avec modèle IA** · Modèle conseillé : Opus (essai, puis amendement de l'ADR 0143)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'ADR 0143 charge `bge-m3` dans LM Studio à côté du modèle de récit, et encode la phrase de chaque tour. Elle a été écrite avant qu'on sache que la mémoire est la première contrainte du poste. Une fois le ticket fait, on sait ce que le RAG coûte sur la Surface, et l'auteur choisit de le garder, de l'alléger ou de le remplacer.

**À faire.**
- Sur la Surface, avec le modèle recommandé par V4-16 : mémoire et temps avec et sans `bge-m3` (quantifications F16, Q8, Q4), l'encodage d'une phrase, l'indexation d'un monde.
- Comparer, sur vingt questions tirées d'une vraie partie, ce que le rappel par vecteurs retrouve et ce qu'un **rappel par les noms cités** retrouverait : la phrase du tour nomme une fiche connue du personnage, ses paragraphes visibles entrent dans le contexte (`pg_trgm` et `unaccent` sont déjà permis, règle 24).
- Dire ce que le budget de contexte de V4-19 laisse au rappel (aujourd'hui 1 500 caractères).
- Soumettre à l'auteur : garder `bge-m3`, l'alléger, ou passer au rappel par les noms sur le poste. Amender l'ADR 0143 d'après son choix. Le rappel par les noms, s'il est retenu, fait l'objet d'un ticket à part.
- Aucun code livré par ce ticket.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Les mesures, dans ce ticket.
- [ ] La comparaison sur vingt questions.
- [ ] Une recommandation soumise à l'auteur, et l'ADR 0143 amendée selon son choix.

**Dépend de.** V4-16.

**Ce qui a été fait** (à remplir à la clôture).

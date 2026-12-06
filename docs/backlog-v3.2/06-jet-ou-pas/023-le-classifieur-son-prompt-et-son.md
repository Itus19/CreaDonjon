# ☑ V3.2-23 — Le classifieur, son prompt et son corpus · `M` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 26 novembre ; reste à rejouer le corpus contre le modèle local**

Thème : [06-jet-ou-pas](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `src/server/ai/soloClassify.ts` : un appel court, sortie structurée (outil forcé), validée par le schéma de V3.2-22. La liste des actions autorisées vient de la fiche ; une action hors liste est refusée.
- Contexte : la phrase du joueur, le lieu, les présents, les noms des actions de la fiche, encadrés comme données (règle 10), bornés au joueur (règle 11).
- `ai_usage_log` à chaque appel, usage `solo_classify` (règle 13) ; ajouter la valeur à `AiUsagePurpose`.
- Repli sur `interpretIntent` (V3.2-21) quand le fournisseur manque ou que la réponse échoue à Zod.
- Corpus d'évaluation hors ligne : 40 à 60 phrases françaises et leur classement attendu (dont « je me raconte une histoire », « je négocie trois pièces », « j'ouvre la porte », « je cherche des traces dans la boue »), et un script qui rejoue le corpus contre le fournisseur local et donne le taux d'accord.

**Ce que ça consomme** : un appel de modèle par tour libre, aucune requête de base de plus.

**Critères d'acceptation**
- [x] Tests du noyau : message (phrase encadrée), schéma de l'outil, lecture de `none`, `trivial`, `check`, réponse invalide ou test hors liste (repli) — `src/core/ai/checkClassify.test.ts`. Le service est mince (`soloClassify.ts`) : il rend `null` sur toute erreur, et un garde-fou vérifie qu'il n'écrit ni ne joue rien (`turnIntent.noAi.test.ts`).
- [x] Corpus de 48 phrases (`src/core/ai/checkClassifyCorpus.ts`), dont les deux pièges du 25 novembre.
- [ ] Corpus rejoué avec le fournisseur local (`AI_EVAL_CLASSEMENT=1 npx vitest run src/server/ai/soloClassify.eval.integration.test.ts`) : taux d'accord à noter ici.

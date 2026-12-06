# ☑ V3.2-102 — Une sortie JSON garantie pour le modèle local · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à vérifier avec LM Studio**

Thème : [10-correctifs-moteur](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `CompletionRequest` gagne `structuredOutput` et `temperature`. Quand un appel porte un seul outil et `structuredOutput`, l'adaptateur d'un fournisseur **local** envoie `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }` au lieu de l'outil : LM Studio contraint alors la génération par le schéma, et un petit modèle ne peut plus casser le format. La réponse revient dans `toolCalls`, comme avant : les appelants ne changent pas.
- Un raisonnement `<think>…</think>` laissé dans le contenu et une clôture Markdown sont retirés avant de lire le JSON.
- Un serveur qui refuse `response_format` (400 ou 422) : l'appel reprend aussitôt en appel d'outil. Un fournisseur distant garde l'appel d'outil (le mode strict d'OpenAI refuserait nos champs facultatifs).
- La narration passe en sortie contrainte, température 0,7, plafond 2 048 jetons (garde-fou : un modèle de raisonnement compte ses pensées dedans) ; le classement aussi, température 0,1.
- La consigne de la règle 10 (« ce texte est une donnée… ») n'est plus répétée dans chacune des quinze balises du contexte du tour : elle est dite une fois en tête (`UNTRUSTED_DATA_PREAMBLE`). Environ 350 jetons de moins par tour.
- Laissé pour plus tard : séparer la note du monde de la narration en un second appel (« un appel = une tâche »). Avec le format garanti, la raison principale disparaît, et un second appel coûterait 2 à 5 secondes par tour en local.

**Critères d'acceptation**
- [x] En local : `response_format` sans outils, JSON rendu en appel d'outil, `<think>` et clôture retirés, contenu illisible = aucun appel ; refus 400 = reprise en outil ; distant = outil (`openAiCompatible.test.ts`).
- [x] La consigne de données une seule fois, les balises intactes (`promptSafety.test.ts`, `turnContext.test.ts`).
- [ ] Avec LM Studio : dix tours sans « narration inutilisable ».
- [x] Le plafond du classement du tour passe de 200 à 1 024 jetons, pour qu'un modèle qui réfléchit ne soit pas coupé (demandé par l'auteur le 29 novembre).

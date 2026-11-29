# V3.2 — 10. Les trois correctifs du moteur : contexte de scène, oracle, sortie JSON

**Origine :** l'audit du 18 novembre (fil « Auditer le moteur solo et les prompts IA ») et le backlog de réflexion du solo <https://claude.ai/artifact/13LNhAWDRnZiwXZ7TKsYxi>, manques M1 à M4, M8 et M9. Mis en attente le 18 novembre, lancés par l'auteur le 28 novembre.

**Décision :** [ADR 0125](../adr/0125-l-oracle-des-actions-libres.md) pour l'oracle.

Une bonne part de ce que l'audit demandait a été livrée entre-temps : le nom et les pronoms du personnage, la description du lieu, le rôle des PNJ et les dernières actions du joueur (V3.2-17), le classement « faut-il un jet ? » et la réussite automatique (V3.2-22 à 24, ADR 0113). Ces trois tickets ferment ce qui restait.

---

### ☐ V3.2-100 — Le récit connaît l'état du personnage et le tempérament des présents · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à vérifier en jouant**

- Le contexte du tour dit l'état du personnage joué, lu sur son état de jeu : PV et un mot qui les résume (« en pleine forme », « blessures sérieuses », « hors de combat »), PV temporaires, états, épuisement, jets contre la mort à 0 PV. Tournures épicènes : aucun accord à deviner.
- Les PV max sont une valeur dérivée (règle 16) : le tour qui vient de calculer la fiche les transmet (`TurnOutcome.actorHpMax`). « Raconter autrement » et la reprise après une réaction ne les ont pas : l'état y dit les PV seuls, sans mot.
- Sans ligne d'état de jeu (fiche jamais ouverte), rien n'est dit : l'état par défaut dirait « 0 PV ».
- La ligne de chaque PNJ présent dit son tempérament, lu sur son bloc `personality` : les deux pôles les plus marqués, sa façon de parler et deux tics au plus. Un bloc que seul le MJ voit passe dans les secrets du MJ (ADR 0117), que l'IA joue sans les dire.
- Coût : une lecture de plus par tour narré (l'état de jeu) ; le bloc `personality` vient dans la lecture des blocs `text` déjà faite.

**Critères d'acceptation**
- [x] À 3 PV sur 12, empoisonné : « PV 3/12, au bord de l'effondrement ; états : Empoisonné » dans la balise du personnage, et une consigne hors balise (`turnContext.test.ts`).
- [x] Un PNJ « Impulsivité extrême, Dureté forte », parlant sec : sa ligne le dit ; un pôle neutre n'est jamais cité (`sceneCharacters.test.ts`).
- [ ] En jouant : blessé, le récit ne dit plus le personnage frais et dispos ; un PNJ bourru parle autrement qu'un PNJ chaleureux.

### ☐ V3.2-101 — Un oracle oui/non pour les actions libres incertaines · `M` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à rejouer le corpus et à vérifier en jouant**

- Le classement du tour (ADR 0113) gagne une quatrième réponse, `oracle` : l'action ne dépend d'aucun talent du personnage, mais son issue dépend de ce que le monde contient et que rien n'a encore établi (« y a-t-il une porte de derrière ? »). Le modèle donne seulement une probabilité, dans une liste fermée : `improbable`, `incertain`, `probable`.
- Le serveur lance un d20 (`serverRng`) contre un seuil : 15, 11 ou 7 (30 %, 50 %, 70 % de oui). Deux de marge de chaque côté du seuil donnent « oui, mais » et « non, mais » ; un 20 naturel « oui, et », un 1 naturel « non, et » (`src/core/rules/oracle.ts`, pur).
- Le fait part dans le fil et chez le narrateur ; le tirage est journalisé avec le tour (`resolution: "oracle"`, `oracle: { likelihood, d20, answer }`). Une consigne dit au narrateur de raconter la réponse sans la changer, et que seul le wiki l'emporte sur elle.
- Jamais pour chercher ou fouiller (un test), ni pour ce qu'un PNJ possède, vend ou coûte (tiré par le moteur), ni pour convaincre (un test).
- Sans modèle ou sans réponse valide : le lexique décide, comme avant. Aucune migration.

**Critères d'acceptation**
- [x] Seuils, marges et extrêmes testés ; probable dit oui 14 fois sur 20, incertain 10, improbable 6 (`oracle.test.ts`).
- [x] Une réponse `oracle` sans probabilité, avec une probabilité inconnue, ou qui donne elle-même la réponse est écartée (`checkClassify.test.ts`).
- [x] Corpus : trois phrases d'oracle et un piège (« est-ce qu'il pleut encore dehors ? » : rien à trancher, la météo est connue).
- [ ] Corpus rejoué avec le fournisseur local (`AI_EVAL_CLASSEMENT=1 npx vitest run src/server/ai/soloClassify.eval.integration.test.ts`).
- [ ] En jouant : « y a-t-il une porte de derrière ? » montre le fait de l'oracle dans le fil, et le récit le suit.

### ☐ V3.2-102 — Une sortie JSON garantie pour le modèle local · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à vérifier avec LM Studio**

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

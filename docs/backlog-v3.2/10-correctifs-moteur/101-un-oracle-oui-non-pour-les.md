# ☑ V3.2-101 — Un oracle oui/non pour les actions libres incertaines · `M` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à rejouer le corpus et à vérifier en jouant**

Thème : [10-correctifs-moteur](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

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

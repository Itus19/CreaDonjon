# ☑ V3.2-268 — « Présents » montre les inconnus, avec ce qu'on en voit · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Le fil parle de gens que l'onglet « Présents » ne montre pas. Un présent inconnu doit apparaître comme « inconnu », avec sa description physique seule. Reprend V3.1-227 ; lié à V3.2-013.

**À faire.**
- Reprise de : V3.1-227 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Dépend de V3.2-266 : tant qu'aucun figurant n'est tiré, il n'y a rien à lister (fusionné, PR #229).
- [x] ADR écrit ([0143](../../adr/0143-les-inconnus-de-la-scene.md)) : figurants et personnes du wiki, esquisse B (choix de l'auteur, 7 décembre).
- [x] Un présent inconnu apparaît sous ce qu'on en voit, avec l'étiquette « inconnu·e », sans que son vrai nom quitte le serveur.

**Dépend de.** V3.2-266.

**Ce qui a été fait** (7 décembre 2026, branche `claude/project-thread-y3n6h1`).
- Noyau : `src/core/rules/inconnus.ts` (titre vu, esquisse inconnue, révélation par le récit, qui voiler), `SceneSketch.trueName` ; titres appariés aux détails du tirage de secours (`figurantDeSecours.ts`).
- Serveur : une esquisse tirée entre sous son titre, le nom tiré en secret (`sceneSketches.ts`), ancrée sous son titre avec son vrai nom dans `entity_true_names` ; le vrai nom part au modèle en secret du MJ (`turnContext.ts`) ; la narration qui le dit le révèle (`soloNarration.ts`). `voilerLesInconnus` (`soloScene.ts`) pose un nom pour la table sur une personne du wiki jamais vue, seulement dans une partie à monde propre ; `loadSceneView` dit `inconnu`.
- Écran : « ? » dans le rond, titre en italique et étiquette « inconnu·e » (onglet Présents, rail, volet d'une personne) ; planche « Ronds des présents » mise à jour.
- Vérifié par `inconnus.test.ts`, `sceneSketches.test.ts`, `soloScene.test.ts`.
- Reste : la vérification à l'écran avec LM Studio, rangée en fin de V4.

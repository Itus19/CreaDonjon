# ☑ V3.2-38 — Les absents : témoignages et personnalités publiques · `M` · avec modèle IA — **fait le 5 décembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Personnalités publiques (§3.1) : découverte `mentioned` d'avance pour quiconque vit dans leur domaine.
- Un PNJ qui parle d'un absent : le moteur le retrouve ou le matérialise par sa graine, crée sa page (`mentioned`) et y note un **témoignage attribué** (« selon Mabelle… »), jamais un fait. Un détail qui contredit la simulation est refusé, ou marqué rumeur fausse si l'informateur a une raison de mentir (franchise, V3.2-40).

**Critères d'acceptation**
- [ ] Demander « où trouver le forgeron ? » crée sa page avec le témoignage, et aller voir confirme ou dément. (Câblé et testé hors modèle ; à vérifier avec le modèle local, « À vérifier par l'auteur ».)
- [x] La vérité ne quitte jamais le serveur (règle absolue 5) : le bloc « Témoignages » ne porte que la phrase attribuée ; vrai nom, personnalité et routine restent dans les blocs réservés au MJ et la simulation.

**Réalisé** : `src/core/worldgen/testimony.ts`. Les personnalités publiques sont le noble et le prêtre de chaque ville (ses deux premiers notables, toujours tirés) : en arrivant dans la ville (`soloScene`), elles reçoivent leur page sous leur vrai nom, qui est public, et la découverte `mentioned`, une fois par ville (`scene.publicFiguresCities`). Les absents : quand le joueur pose une question à un présent, le contexte du tour liste les absents (`absents-de-la-ville`, vingt-quatre au plus) : les notables de la ville sous leur page s'ils en ont une, et les personnages du wiki (décision de l'auteur, 5 décembre), dans l'ordre personnalités publiques, personnages du wiki qui vivent ou travaillent dans la ville (`located_in` ou `works_at` vers elle ou un de ses lieux, `rattachesALaVille`), autres notables, autres personnages du wiki ; quatre lectures en parallèle, seulement sur une question, et la narration peut remplir `testimony` (informateur, absent, phrase). Le moteur juge l'informateur et l'absent (`validerTemoignage`), donne sa page au notable qui n'en a pas (`creerPageDeNotable`, extrait des intrigues), note « Selon Mabelle : « … » » dans le bloc public « Témoignages » par `ai_proposals` (ADR 0114 : « Changements » et « Annuler ce tour » le retrouvent), fait connaître la page (`mentioned`) et cite le témoignage dans la ligne du tour. La vie du lieu garde la page de sa ville (`life.cityId`).

**Écarts** : un détail qui contredit la simulation n'est pas encore refusé ni marqué rumeur fausse : la franchise (V3.2-40) vient d'arriver et dira si l'informateur a une raison de mentir, ce branchement reste à faire ; en attendant, tout reste un témoignage attribué, que la simulation confirme ou dément sur place. Une page de notable créée par une intrigue garde son libellé pour nom, même si c'est une personnalité publique.

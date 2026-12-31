# ☐ V4-383 — Lire : les inscriptions, les langues mortes et les langues secrètes (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'écrit n'a de langue que dans les livres (V4-345). Les langues rares et secrètes des règles (druidique, argot des voleurs, langue des signes) ne font rien en jeu.

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Une inscription a une langue : les indices des énigmes (V4-358), les placards (V4-348), les stèles des ruines. `saitLire` (V4-345) décide, un scribe traduit là où il y en a.
2. Dans une ruine, la langue de l'inscription est celle que la ville parlait à sa chute (V4-381 au cran `peoples` ; au cran `rules`, celle de l'espèce qui l'a bâtie).
3. L'argot des voleurs : il vaut un cran de confiance auprès du milieu (§6, `envers`), et fait lire les marques d'une maison sûre.
4. Le druidique : il fait lire les marques laissées dans la nature, un danger ou une source sur la route (`voyages`).
5. La langue des signes commune : parler sans bruit à qui la connaît (pas de test de Discrétion perdu en parlant).
6. Une énigme garde toujours un autre chemin que la lecture (règle de V4-291).

À ne pas faire : faire d'une langue une clé unique ; écrire le contenu d'une inscription non lue dans la charge envoyée au client (règle 5).

**Critères d'acceptation**
- [ ] Un indice d'énigme dans une langue non lue n'est pas envoyé au client.
- [ ] Les trois langues secrètes ont chacune leur effet, testé.
- [ ] Au cran `simple`, rien ne change.

**Dépend de.** V4-376 ; V4-381 pour les langues mortes.

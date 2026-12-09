# ☐ V4-98 — L'empreinte magique d'une contrée · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut (9 décembre 2026) que les plantes, les bêtes et les denrées puissent être changées par une longue exposition à la magie : source naturelle, guerres magiques. Il faut d'abord savoir où la magie a marqué le monde. Une fois le ticket fait, le noyau sait dire, pour une contrée et une date, son empreinte magique (nulle, faible, nette, forte) et sa teinte.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` (quels faits laissent quelle empreinte et quelle teinte, à quel rythme elle monte et s'efface), dans les règles communes du §12.
- Les **sources naturelles** : quelques-unes par monde, tirées à graine fixe d'après le relief à la création du monde ; aucune carte fixe.
- Les **faits de l'histoire** qui marquent : guerre de mages, catastrophe magique, puissance installée, artefact resté longtemps en place, lieu maudit ou sacré. Ce ticket lit le journal ; il ne crée pas ces faits (ils viennent de V4-42, des artefacts de V3.2-199 et des catastrophes).
- `src/core/nature/empreinte.ts`, pur, tests d'abord : `empreinteMagique(contrée, date)` rend un niveau et une teinte (`fire`, `cold`, `storm`, `life`, `death`, `mind`, `shadow`, `light`) ; montée en décennies, effacement en siècles, débordement sur les contrées voisines.
- Règle 16 : rien n'est stocké ; le calcul part du monde et de son journal.
- Le wiki de la partie : une terre marquée se dit sur la page du lieu quand le personnage l'apprend (un PNJ, un jet d'Arcanes, un signe vu).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une guerre de mages laisse une empreinte nette sur sa contrée, faible sur les voisines, et nulle trois siècles plus tard (test).
- [ ] Sur vingt graines, chaque monde a au moins une source naturelle, et moins d'une contrée sur dix à forte empreinte (test).
- [ ] Même monde, même date : même empreinte et même teinte (test).
- [ ] Le budget de temps de la simulation tient (§12.9).

**Dépend de.** Rien pour les sources naturelles ; V4-42 pour les faits magiques de l'histoire.

**Ce qui a été fait** (à remplir à la clôture).

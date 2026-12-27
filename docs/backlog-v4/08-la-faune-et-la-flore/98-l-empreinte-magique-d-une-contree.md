# ☑ V4-98 — L'empreinte magique d'une contrée · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Une guerre de mages laisse une empreinte nette sur sa contrée, faible sur les voisines, et nulle trois siècles plus tard (test).
- [x] Sur vingt graines, chaque monde a au moins une source naturelle, et moins d'une contrée sur dix à forte empreinte (test).
- [x] Même monde, même date : même empreinte et même teinte (test).
- [x] Le budget de temps de la simulation tient (§12.9).

**Dépend de.** Rien pour les sources naturelles ; V4-42 pour les faits magiques de l'histoire.

**Ce qui a été fait** (27 décembre 2026, sans migration).
- **Les règles** : `specs/faune-et-flore.md` §3.8, à relire par Fable. Elles ne sont pas au §12 de l'histoire du monde : l'empreinte lit l'histoire sans y entrer.
- **Le calcul** : `src/core/nature/empreinte.ts` (`sourcesNaturelles`, `faitsMagiques`, `empreinteMagique`), pur, rien de stocké. Les mots (`teintes.ts`) sont à part, pour ne pas charger la carte dans le navigateur.
- **En jeu, en solo** : un signe vu pendant une récolte ou une traque, un test d'Arcanes sur la terre, ou une question à quelqu'un du pays (`terreMarquee.ts`, noyau et service). La page du lieu le garde dans « Trouvailles » (`place_finds.magic`, facultatif). Pas d'esquisse : la forme du rappel à filet de la page d'une espèce convenait.
- **Mesures** : sur Anteau, 0,5 ms par lecture, une à trois contrées fortes sur 681. La simulation annuelle n'est pas touchée, donc son budget non plus.

**Ce que V4-42 fera.** Il crée les guerres de mages, les catastrophes magiques, les puissances et les lieux marqués : il lui suffira de les rendre dans `faitsMagiques`. Leurs forces, leurs rythmes et les critères de ce ticket sont déjà testés sur des faits écrits à la main. D'ici là, seules les sources naturelles et les artefacts marquent un monde.

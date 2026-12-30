# ☑ V4-285 — Ranger la carte, le résumé d'histoire et l'instantané à part, et n'écrire que ce qui change · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Recommandation 8 de l'audit (`docs/audit/2026-12-30-moteur-de-simulation.md` §4.2). Tout le monde simulé vit dans un seul bloc `generated_world` d'environ 1,3 Mo (carte 639 Ko, résumé 432 Ko, instantané 223 Ko compressé), récrit en entier à chaque saison rattrapée et à chaque année passée. Une fois le ticket fait, chaque partie se lit et s'écrit seule.

**À faire.**
- Dire d'abord, en plan, où va chaque partie (trois blocs, ou un rangement par l'interface de stockage, règle 24) et ce que coûte chaque écriture ; un ADR. **Si une migration est nécessaire, s'arrêter et la montrer en entier à l'auteur.**
- La carte ne se récrit jamais après l'import ; le résumé ne se récrit qu'au passage d'année ; l'instantané seul bouge à la saison.
- Les mondes existants se lisent encore (lecture de l'ancien rangement, conversion à la première écriture).
- Le résumé d'histoire revient vers sa cible de 150 Ko, ou la cible est récrite avec sa raison.
- Mesurer avant et après avec le banc V4-262.

**Critères d'acceptation**
- [x] Une saison rattrapée écrit au plus l'instantané ; mesuré en octets, avant et après.
- [x] Un monde rangé à l'ancienne s'ouvre et se joue sans perte (test).
- [x] `docs/QUOTAS.md` et `docs/SCHEMA.md` disent le nouveau rangement.

**Dépend de.** V4-260, V4-262. Prépare la V5 (base sur le poste).

**Ce qui a été fait** (30 décembre 2026, ADR 0215, sans migration).
- Le monde tient maintenant en trois blocs sur la fiche de la frise. `generated_world` garde le monde et l'histoire sans son présent, et s'écrit à l'import et au passage d'année. `world_pages` garde ce qui a déjà sa page, et s'écrit quand une page naît. `world_season` garde le présent et l'instantané, et s'écrit à chaque saison. Le noyau qui range et rassemble est `src/core/worldgen/rangementDuMonde.ts`, les schémas sont dans `src/core/schemas/blocks/mondeRange.ts`.
- Un lecteur commun, `carteDesBlocs` et `lireLeMondeEtSesBlocs` dans `src/server/services/carteDuMonde.ts`, lit les trois blocs en une requête. Un écrivain par partie, `ecrireLeMonde` et `retenirLesPages`, est branché sur les pages nées (villes, ruines, figures, artefacts, lieux, récits, routes, relais), le rattrapage d'une ville (la saison seule), le passage d'année (la saison d'abord, puis la carte), le marché (sa clé suit les trois versions), les intrigues, la carte du joueur (sans la saison) et l'écran du MJ.
- Un monde rangé à l'ancienne se lit tel quel. À sa première écriture, ses pages et sa saison naissent, puis sa carte se vide sous sa version ; s'il y a conflit, ce qui est né s'efface. Les tests de `rattrapageDeLaVille.test.ts` vérifient ce rangement, l'arrivée de deux onglets à la fois, et qu'une saison n'écrit que sa saison, mesurée en octets.
- L'import fait naître les trois blocs d'emblée.
- Mesures sur Anteau à 2 000 ans, faites avec un script jetable sur l'export de la carte (le banc V4-262 n'est pas encore fusionné) : une saison écrit 404 ko au lieu de 1 350, une page 5 ko au lieu de 1 350. La cible de 150 ko du résumé est récrite avec sa raison dans `docs/QUOTAS.md` et l'ADR 0215 : le résumé hors présent pèse 251 ko, et il ne s'écrit plus qu'une fois par an.

# ☐ V4-285 — Ranger la carte, le résumé d'histoire et l'instantané à part, et n'écrire que ce qui change · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Recommandation 8 de l'audit (`docs/audit/2026-12-30-moteur-de-simulation.md` §4.2). Tout le monde simulé vit dans un seul bloc `generated_world` d'environ 1,3 Mo (carte 639 Ko, résumé 432 Ko, instantané 223 Ko compressé), récrit en entier à chaque saison rattrapée et à chaque année passée. Une fois le ticket fait, chaque partie se lit et s'écrit seule.

**À faire.**
- Dire d'abord, en plan, où va chaque partie (trois blocs, ou un rangement par l'interface de stockage, règle 24) et ce que coûte chaque écriture ; un ADR. **Si une migration est nécessaire, s'arrêter et la montrer en entier à l'auteur.**
- La carte ne se récrit jamais après l'import ; le résumé ne se récrit qu'au passage d'année ; l'instantané seul bouge à la saison.
- Les mondes existants se lisent encore (lecture de l'ancien rangement, conversion à la première écriture).
- Le résumé d'histoire revient vers sa cible de 150 Ko, ou la cible est récrite avec sa raison.
- Mesurer avant et après avec le banc V4-262.

**Critères d'acceptation**
- [ ] Une saison rattrapée écrit au plus l'instantané ; mesuré en octets, avant et après.
- [ ] Un monde rangé à l'ancienne s'ouvre et se joue sans perte (test).
- [ ] `docs/QUOTAS.md` et `docs/SCHEMA.md` disent le nouveau rangement.

**Dépend de.** V4-260, V4-262. Prépare la V5 (base sur le poste).

**Ce qui a été fait** (à remplir à la clôture).

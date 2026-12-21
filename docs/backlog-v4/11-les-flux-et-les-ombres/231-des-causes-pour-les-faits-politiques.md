# ☐ V4-231 — Une cause pour chaque fait politique : naissances et chutes d'États, soulèvements, capitales, religions · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le banc de cohérence (V4-223) trouve, sur Anteau et sur le monde d'essai, environ 1 % des événements sans cause hors des racines admises : `state_birth`, `state_fall`, `uprising`, `capital_moved`, `state_religion` et `schism`. La chaîne des causes s'y arrête, et la page MJ d'un événement ne pourra pas dire pourquoi un royaume est tombé. Une fois le ticket fait, chacun de ces genres porte sa cause structurée (`specs/histoire-du-monde.md` §12.5, §12.6).

**À faire.**
- À l'écriture, dans `guerres.ts`, `revoltes.ts`, `politique.ts` et `religions.ts` : le facteur qui a pesé le plus (une stabilité basse et depuis quand, la guerre perdue, la capitale prise, la sécession, l'annexion) et `because` (la paix, la prise de ville ou l'effondrement d'où il découle). Les genres de cause nouveaux s'ajoutent à `Cause` dans `sim/journal.ts`.
- `town_taken` porte déjà `guerre`, mais sans identifiant : lui donner celui de sa guerre (attention, la liste des camps peut changer avant la paix ; garder l'identifiant fixé à l'ouverture).
- Aucun tirage nouveau, aucune constante changée : seul le journal gagne ses causes.

**Critères d'acceptation**
- [ ] `npm run apercu:coherence` : `evenements_sans_cause` à 0 sur Anteau et sur les vingt graines.
- [ ] La chaîne des causes d'une chute d'État remonte au moins à sa cause et à la cause de sa cause (test).

**Dépend de.** V4-223.

**Ce qui a été fait** (à remplir à la clôture).

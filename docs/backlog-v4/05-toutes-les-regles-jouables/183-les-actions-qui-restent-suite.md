# ☐ V4-183 — Les actions qui restent, suite : ce que V4-90 laisse · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Né de : [V4-90](90-les-actions-qui-restent.md)

**Objectif.** Né de V4-90 (13 décembre 2026). Se cacher, Influencer, Étudier, les outils et l'interaction gratuite se jouent en solo et à la table ; restent quelques cas que la PR de V4-90 n'a pas couverts.

**À faire.**
- **Se cacher paie l'action** : en solo comme à la table, le test de Discrétion en combat ne dépense pas encore l'action du tour (`combatHide.ts`, `seCacherSolo.ts`).
- **Influencer, le délai** : après un échec, la même demande ne se retente pas de la même manière avant 24 heures (`data/srd/actions-2024.json`, `attenteApresEchecHeures`) ; le solo ne le suit pas encore.
- **Influencer, la langue** : la créature doit comprendre ce qu'on lui dit (sauf Dressage) ; non vérifié.
- **Influencer à la table** : l'attitude vient du seul camp ; l'amitié ressentie par un PNJ du wiki n'est pas lue.
- **Effets simultanés** : l'ordre est fixe (`effetsSimultanes.ts`) ; la personne dont c'est le tour ne peut pas encore le choisir.
- **L'interaction au changement d'arme** : équiper une arme depuis la fiche, en combat, ne coche pas la case « Interaction ».
- **Étudier un monstre du ruleset à la table** : sans fiche du wiki, la réussite renvoie au MJ (« Le MJ dit ce qu'on sait ») ; rien n'est découvert.

**Critères d'acceptation**
- [ ] Chaque point ci-dessus est joué, avec un test du noyau quand il porte une règle.
- [ ] Les lignes concernées de `docs/couverture-regles-generales.md` sont à jour.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-90.

**Ce qui a été fait** (à remplir à la clôture).

# ☑ V3.2-150 — Déléguer à nouveau, avec des briefs à jour · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

La délégation est en place mais n'est presque plus utilisée depuis le 26 novembre, et ses fiches pointent vers les anciens backlogs.

- `.claude/agents/dev-sonnet.md` et le skill `deleguer` : le ticket se trouve par `npm run ticket` (V3.2 d'abord) ; les tests se lancent par `npm run test:unit` ou le fichier touché, jamais `npm run test` (journal, V3.1-25).
- `.claude/agents/aide-haiku.md` : rendre un résumé de test de dix lignes au plus, pour que les journaux restent hors du contexte d'Opus.
- Reclasser les tickets ☐ du V3.2 marqués « Opus » qui ne touchent ni conception, ni RLS, ni migration, ni noyau, ni IA (écran d'après une planche décidée, branchement d'une route existante) : ils passent « Sonnet ». La liste est soumise à l'auteur avant d'être appliquée.
- `CLAUDE.md`, « Répartition par modèle » : rappeler que l'autorisation durable vaut aussi dans les fils de projet.

**Critères d'acceptation**
- [x] Plus aucune fiche d'agent ni le skill ne citent les backlogs V3 et V3.1 comme point d'entrée.
- [x] Les tickets à reclasser sont listés dans ce ticket.
- [ ] Le prochain ticket « Sonnet » est délégué et noté dans `docs/DELEGATIONS.md`.

**Dépend de.** V3.2-149 (`npm run ticket`, `npm run test:unit`).

**Fait le 5 décembre** (PR #138, accord de l'auteur : « fais les corrections »). Fiches `dev-sonnet` et `aide-haiku`, skill `deleguer` (ticket par `npm run ticket`, `test:unit` jamais `test`, planche lue par section, résumé de dix lignes, découpe d'un ticket « Opus »). Le reclassement a montré que le chiffre de 83 % tenait surtout aux tickets déjà faits : des 12 tickets ouverts, la plupart touchent vraiment le noyau, l'IA ou un filtre serveur. Proposés : V3.2-68 en Sonnet et V3.2-142 découpé (filtre serveur Opus, dessin Sonnet) ; les deux ont été codés par d'autres fils pendant ce ticket, le reclassement est donc sans objet. Le gain viendra donc surtout de la **découpe** des tickets Opus (écran à Sonnet, vérifications à Haiku), écrite dans le skill. Reste le troisième critère, au prochain ticket délégué.

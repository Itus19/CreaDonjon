# ☑ V4-185 — Les actions qui restent, suite 2 : ce que V4-183 laisse · `XS` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Né de : [V4-183](183-les-actions-qui-restent-suite.md)

**Objectif.** Né de V4-183 (13 décembre 2026). Trois cas mineurs restent après la PR 383.

**À faire.**
- **Le délai de l'Influence à la table** : le solo suit les 24 heures après un échec ; à la table, le MJ s'en souvient seul (rien n'est noté sur le combat).
- **Revêtir une armure en combat** : équiper une armure depuis la fiche compte une interaction, alors que la règle demande des minutes (le moteur ne distingue pas encore l'armure des autres objets à l'équipement).
- **Les PNJ et les effets simultanés** : un monstre suit toujours l'ordre par défaut (soins d'abord) ; le MJ ne peut pas encore poser de préférence pour lui.

**Critères d'acceptation**
- [x] Chaque point ci-dessus est joué, avec un test du noyau quand il porte une règle.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-183.

**Ce qui a été fait** (13 décembre 2026, dans la PR 383, à la demande de l'auteur « Compléter d'abord »).
- **Le délai de l'Influence à la table** : un test raté note la créature et la compétence sur le compte du tour de qui influence (`cleDInfluenceRatee`, `turn_usage.once`) ; le même essai est refusé en mots, sans rien payer, pour le reste du combat (bien moins que 24 heures). Le MJ peut toujours accorder sans test.
- **Équiper en combat** (`coutDeLEquipement`, durées dans `data/srd/actions-2024.json`) : une arme est l'interaction ; un bouclier, l'action Utiliser ; une armure prend des minutes (1, 5 ou 10 pour la revêtir ; 1, 1 ou 5 pour l'ôter) : rien n'est compté, le journal le dit.
- **L'ordre des effets d'un monstre** : le MJ pose la préférence sur sa ligne (`ONCE_ORDRE_DES_EFFETS`, route `combats/[combatId]/effect-order`), avec les mêmes pastilles dans le volet du monstre ; lue par les effets de chaque tour.

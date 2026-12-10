# ☐ V4-135 — Les actions bonus, réactions et actions légendaires manquantes des monstres du SRD 2024 · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-60 (10 décembre, ADR 0160) a laissé. `data/srd/srd-2024.json`, tiré du texte du SRD 5.2.1 anglais, n'a presque pas d'actions bonus, de réactions ni d'actions légendaires : le texte en compte 72 sections « Bonus Actions », 26 « Reactions » et 28 « Legendary Actions », les données 3 monstres légendaires. Le Dragon rouge adulte perd ainsi ses actions légendaires. Les traductions françaises de ces sections manquent aussi. Et l'Incantation d'une fiche française ne se lit pas comme des briques.

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `scripts/ingest-srd.ts` (`actionEntries`, `legendaryActionsBlock`), `src/core/rules/actionDeCreature.ts` (`jeuDuTexte`).
- **Données** : relire les sections manquantes dans le texte du SRD anglais, les ranger dans `bonus_actions`, `reactions` et `legendary_actions` (avec `legendary_desc`), et leurs traductions dans les données françaises, appariées par `id`.
- **Moteur** : rien de neuf pour les actions bonus et les réactions (coût dans `play.cost`) ; le budget légendaire attend V4-115.
- **Incantation** : lire l'incantation française (« à volonté », « 1/jour chacun ») comme l'anglaise (`incantationDuPnj`).

**Critères d'acceptation**
- [ ] Les 72 actions bonus, 26 réactions et 28 blocs légendaires du SRD 2024 sont dans la fiche, en anglais et en français.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables ne baisse pas.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-60. Le budget légendaire : V4-115.

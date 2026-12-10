# ☑ V4-135 — Les actions bonus, réactions et actions légendaires manquantes des monstres du SRD 2024 · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-60 (10 décembre, ADR 0160) a laissé. `data/srd/srd-2024.json`, tiré du texte du SRD 5.2.1 anglais, n'a presque pas d'actions bonus, de réactions ni d'actions légendaires : le texte en compte 72 sections « Bonus Actions », 26 « Reactions » et 28 « Legendary Actions », les données 3 monstres légendaires. Le Dragon rouge adulte perd ainsi ses actions légendaires. Les traductions françaises de ces sections manquent aussi. Et l'Incantation d'une fiche française ne se lit pas comme des briques.

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `scripts/ingest-srd.ts` (`actionEntries`, `legendaryActionsBlock`), `src/core/rules/actionDeCreature.ts` (`jeuDuTexte`).
- **Données** : relire les sections manquantes dans le texte du SRD anglais, les ranger dans `bonus_actions`, `reactions` et `legendary_actions` (avec `legendary_desc`), et leurs traductions dans les données françaises, appariées par `id`.
- **Moteur** : rien de neuf pour les actions bonus et les réactions (coût dans `play.cost`) ; le budget légendaire attend V4-115.
- **Incantation** : lire l'incantation française (« à volonté », « 1/jour chacun ») comme l'anglaise (`incantationDuPnj`).

**Critères d'acceptation**
- [x] Les actions bonus, réactions et blocs légendaires des 316 monstres de la donnée sont dans la fiche, en anglais et en français (75, 22 et 30 : les autres sections du texte appartiennent à des créatures absentes de `srd-2024.json`).
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables ne baisse pas.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-60. Le budget légendaire : V4-115.

**Ce qui a été fait** (10 décembre 2026, dans la PR de V4-60, à la demande de l'auteur : « Compléter d'abord »).
- `scripts/completer-actions-monstres-2024.ts` (fichiers seuls, à blanc par défaut, `--write`) relit les deux textes du SRD 5.2.1 : 75 actions bonus, 22 réactions et 30 blocs légendaires (avec « Legendary Action Uses ») entrent dans `data/srd/srd-2024.json`. Les trois monstres qui avaient déjà leurs actions légendaires chiffrées les gardent.
- Leur traduction officielle est appariée à l'anglais par ce que les deux textes ont en commun (dés, DD, bonus, distances converties, usages, noms d'actions et de sorts cités, mots de règle) : toutes les entrées sont appariées, aucune hésitation. Elles vont dans `data/srd/monstres-actions-fr-2024.json` avec l'`id` de l'entrée anglaise ; `ingest-srd.ts` les verse dans la traduction de chaque fiche (`ajouterActionsTraduites`, idempotent). Une traduction mêlée s'apparie par `id` pour les entrées qui en portent, par les nombres pour les autres.
- L'incantation devient une brique (`play.spellcasting`, F4) : caractéristique, DD, bonus, sorts par clé de fiche, à volonté ou x par jour, niveau. Lue à l'import dans le texte anglais ; le moteur la lit d'abord, si bien qu'une fiche affichée en français garde ses sorts. Sans brique, un texte français ne donne pas de clé de sort et n'est pas deviné. Aucune créature personnelle n'a d'incantation aujourd'hui.
- Le relevé compte jouée une réaction qui ajoute à la CA (Parade, `paradeDuPnj`).
- **Couverture** : les sections ajoutées comptent dans la fiche. 13 des 97 actions bonus et réactions se jouent ; les monstres entièrement jouables attendus passent donc de 53 (relevé actuel) à 78 sur 316, et non à 103 comme la simulation de V4-60 sans ces sections. 730 des 880 actions se jouent.
- **Ce qui reste** : jouer les autres actions bonus et réactions (lancer un sort en action bonus, Foncer, Se désengager ou Se cacher, se téléporter, changer de forme, avaler) : [V4-139](139-les-actions-bonus-et-reactions-des-monstres.md) ; le budget légendaire : V4-115 ; 19 créatures du SRD 2024 absentes de `srd-2024.json` (Pirate, Capitaine de la garde…), relevées en passant : V4-139 aussi.


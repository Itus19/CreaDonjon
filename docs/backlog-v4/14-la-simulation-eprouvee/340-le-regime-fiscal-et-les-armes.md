# ☐ V4-340 — Le régime fiscal et les armes, déduits : qui paie, qui perçoit, qui se bat (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-283](283-concevoir-l-impot-la-depense-et-l-armee.md) : les cinq axes déduits d'un État et les portes du soin d'une ville (`specs/societes.md` §7.2, §7.5, §7.7, ADR 0205).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `worldgen/finances.ts` : `TAX_BASES`, `TAX_FORMS`, `COLLECTORS`, et `regimeFiscal(État)` par tables ordonnées.
2. La table d'incidence par assiette et par genre de groupe, au format de la table des lois de V4-277 ; les exemptions lues sur les droits.
3. `worldgen/armes.ts` : `LEVIES`, `COMMANDS`, `regimeDesArmes(État)`, et la table coût, force, obéissance.
4. `portesDuSoin(ville)` : cinq portes, leur public, leur prix en jours de train de vie.
5. Les phrases (`src/i18n/`) ; le réglage de monde `finances` ; les champs optionnels du MJ.

À ne pas faire : garder un axe ; introduire un taux d'impôt réglable ; donner à l'impôt un effet direct sur la richesse.

**Critères d'acceptation**
- [ ] Les quatre États du §7.9 sortent des tables avec les crans écrits dans la spec.
- [ ] Rien n'est ajouté à l'instantané ; réglage `simple` inchangé à l'octet.

**Dépend de.** V4-277, V4-332. Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).

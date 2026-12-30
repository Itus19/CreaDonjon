# ☑ V4-340 — Le régime fiscal et les armes, déduits : qui paie, qui perçoit, qui se bat (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Les quatre États du §7.9 sortent des tables avec les crans écrits dans la spec.
- [x] Rien n'est ajouté à l'instantané ; réglage `simple` inchangé à l'octet.

**Dépend de.** V4-277, V4-332. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026, sans migration). Noyau pur, aucun chargement de plus. Rien ne l'appelle encore dans l'histoire ni en jeu : c'est l'objet de V4-341 et V4-342.
- `src/core/worldgen/finances.ts` : les trois axes de l'impôt (`regimeFiscal`), ce que change qui perçoit (`PERCEPTEURS`), qui paie quand il s'agit d'une personne (`paieLImpot` : le rang exempte seulement là où il ouvre une charge, et qui est asservi ne doit rien), et les cinq portes du soin avec leur public et leur prix (`portesDuSoin`, `soinsOuverts`).
- `src/core/worldgen/armes.ts` : la levée et le commandement (`regimeDesArmes`), et pour chaque levée son coût, sa force et à qui elle obéit (`REGLES_DE_LEVEE`). Un essai tient les soldats payés aux deux constantes de l'histoire d'aujourd'hui.
- Sur qui l'impôt pèse : une table de plus dans `lois.ts` (`EFFETS_DE_L_IMPOT`), au format des autres, chaque ligne avec sa source. Trois genres de gens s'y ajoutent : qui cultive, qui commerce, qui tient un atelier.
- Les phrases : `src/i18n/financesFr.ts`, sans un chiffre de trésor. Le réglage de monde `finances` (`simple` par défaut, `alive`), **pas encore à l'écran** : il ne changerait rien avant V4-341. Les champs optionnels `fiscal` et `arms` du bloc « Régime », sans saisie à l'écran pour l'instant (V4-342).
- **Choix pris, écrits au §7.2** : bandes et lignages ont des pouvoirs émiettés, mais entre tout le monde et non entre des maisons ; et comme aucun fait de l'histoire n'émiette encore les pouvoirs d'un royaume, les maisons jurées se lisent aussi à leur cause (terre aux maisons, parenté forte, pouvoir sans prise). Là où les charges vont à un seul genre, les armes aussi.
- **Reste à mesurer** (V4-341, qui lira l'histoire) : la fréquence de chaque cran sur Anteau. Les seuils sont ceux des autres tables et n'ont pas été confrontés à des États tirés.
- Vérifié : les quatre États du §7.9 donnent les crans de la spécification, chaque cran de chaque axe s'atteint, et rien n'est ajouté à l'instantané ni lu par l'histoire.

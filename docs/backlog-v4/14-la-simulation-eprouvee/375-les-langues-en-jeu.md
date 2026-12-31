# ☑ V4-375 — Les langues en jeu : qui comprend qui, et ce que coûte une langue qu'on ne parle pas · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le réglage de monde `langues` de `specs/societes.md` §1.10, que V4-271 et V4-347 attendaient et qu'aucun ticket ne portait.

**Lignes directrices** (tirées de la spec).
1. Le réglage `langues` : *simples* (défaut, tout le monde se comprend) ou *par peuple*.
2. *Par peuple* : le personnage parle la langue de son peuple d'origine, la langue de commerce de sa région de départ, et une langue de plus par langue de règles de sa fiche.
3. Ce que coûte une langue qu'on ne parle pas : désavantage aux actions Influence, pas de marchandage, nouvelles et coutumes apprises à moitié ; une langue fille ou la langue de commerce lèvent le désavantage.
4. Les voix de V4-347 : chacune parle sa langue (`VoixPresente.langue`), et n'atteint que qui la comprend ; `paroleDIci` ne connaît aujourd'hui que la langue du peuple d'ici.
5. L'apprentissage existe déjà (V4-345, `scene.etudes.langues`) : le relire, ne pas le refaire. L'interprète se loue (V4-97).

**Critères d'acceptation**
- [x] En *simples*, rien ne change.
- [x] Dans une ville dont il ignore la langue, le personnage n'entend que les voix de la langue de commerce.

**Dépend de.** V4-347, V4-345.

**Ce qui a été fait** (31 décembre 2026). Aucune migration : le réglage vit dans la carte, les langues d'une ville sur sa page (`history_present.languages`), celles du personnage dans la scène (« Annuler ce tour » les remet).
- **Règles** : `src/core/worldgen/parlers.ts` (qui comprend qui), `src/core/rules/langues.ts` et `languesEtat.ts`. L'histoire n'est pas touchée : `history/sim/languesDuPresent.ts` lit l'état final et n'écrit qu'un champ de plus au résumé, au réglage *par peuple* seulement (testé : le reste du résumé est identique).
- **Ce que coûte une langue qu'on ne comprend pas** : désavantage aux épreuves de Charisme (Tromperie, Intimidation, Représentation, Persuasion) hors combat, pas de marchandage, une coutume sur deux et pas de fêtes, et les seules voix dont on comprend la langue. Lancer un bruit de sa propre bouche ne marche pas : il faut payer quelqu'un.
- **Les voix** (V4-347) parlent chacune leur langue : le crieur et les lettres celle de cour, le prêche celle de culte, les colporteurs celle de commerce, les autres celle des gens.
- **Serveur et écran** : `services/langues.ts`, carte « Tes langues » (`CarteAGestes`), réglage « Les langues ».

**Mesuré sur Anteau** (681 villes, 14 peuples) : 6 langues de commerce, 2 ko de plus au résumé. Qui part d'une ville avec sa langue et celle du commerce est compris tout à fait dans 18 % des villes du monde, à demi dans 10 %, pas du tout ailleurs.

**Choix maison**, à ajuster si besoin :
- Le peuple d'origine est, dans la ville où l'on est quand le réglage commence à valoir, celui de l'espèce du personnage, sinon le plus nombreux.
- Les langues de règles sans peuple attitré se choisissent en jeu, en entendant une langue d'ici (« Je la parle déjà »), plutôt que dans une liste de noms inconnus.
- À demi (langue parente, de commerce, d'un autre peuple d'ici, ou interprète) : plus de désavantage et l'on marchande, mais les coutumes restent apprises à moitié.
- Un interprète coûte la journée d'une personne qualifiée, d'avance, dans une ville de 1 000 âmes au moins. Une langue parente s'apprend en 25 journées au lieu de 50.
- Au réglage `parole` simple, où les nouvelles n'ont pas de voix, une nouvelle d'ailleurs sur deux se perd.

**Reste.**
- Une personne venue d'un autre peuple parle comme la ville où elle est : sa langue à elle ne compte pas encore.
- L'interprète n'est pas une personne du wiki, on ne lui parle pas.
- Pas essayé en vraie partie.

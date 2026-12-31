# ☑ V4-350 — Le logement : à qui sont les murs, sept toits, et qui ne paie plus (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Donner un toit à chacun, déduit pour les PNJ, gardé pour le personnage (`specs/societes.md` §10.4).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. `landlordDe(ville)` par table ordonnée ; `TOITS` (sept).
2. `loyerDe(ville, quartier)` ; le loyer se retire du train de vie par la voie de `logementPaye`, sans la doubler.
3. `toitDe(personne)` déduit pour un PNJ, lu par `condition.ts` et par le fil de vie (V4-273).
4. Les quatre marches de qui ne paie plus ; l'arriéré est une dette de créancier `person` (V4-335).
5. Le toit et le dû du personnage, avec sa partie. **S'arrêter et demander** si cela exige un changement de schéma.
6. Le prix d'achat (quinze ans de loyer) et où rien ne se vend.

À ne pas faire : créer un délit de vagabondage (la pratique se juge déjà) ; garder le toit d'un PNJ.

**Critères d'acceptation**
- [x] Un loyer existe par quartier, dans les bornes.
- [x] Ne plus payer fait descendre le toit marche par marche, pour le personnage comme pour un PNJ.
- [x] Le train de vie n'est jamais payé deux fois.

**Dépend de.** V4-349 ; V4-332, V4-328 (la résidence).

**Ce qui a été fait** (31 décembre, sans migration).
- **Le noyau** : `economie/logement.ts`. À qui sont les murs (`landlordDe`, six cas, la première ligne vraie), sept toits, le loyer par quartier, le prix d'achat, la marche du dessous, le toit déduit d'un PNJ et celui du personnage.
- **Un PNJ** : sa condition porte son toit (`condition.ts`) ; à la rue, son besoin monte de quinze et le récit peut dire qu'il « dort dehors ». Rien n'est gardé.
- **Le personnage** : son toit, ses mois dus et son arriéré sont dans la scène (`logis`), sans changement de schéma. Le loyer se paie à minuit, après les gages et avant le train de vie. Un mois dû se réclame ; au deuxième, on le met dehors et son toit descend d'une marche.
- **Jamais deux fois** : la journée de train de vie est diminuée du gîte déjà payé, au loyer ou à l'auberge, le plus grand des deux et pas leur somme.
- **La ville garde un chiffre de plus**, et seulement s'il le faut : la commune ou un trône qui tient tout, que la page ne sait pas retrouver seule.
- **Mesuré sur Anteau** (1 000 ans, une graine, 681 villes) : chacun a la sienne dans 277 villes, des maisons louent dans 180, le temple dans 164, les siens 37, la couronne 23. Un loyer au marché va de 7 à 14 po. Un journalier sur douze dort dehors, presque aucun artisan.

*Écarts, dits ici.*
- Le personnage ne peut pas encore choisir un toit ni en acheter un, ni rendre son arriéré : c'est l'écran de V4-351. D'ici là, rien n'appelle `sInstaller` ni `prixDUneMaison` en partie.
- L'expulsion se dit d'une seule façon ; « par qui juge, sinon par la force » demande la procédure de la ville.
- Le fil de vie d'un PNJ (V4-273) ne garde pas les quatre marches : seul le toit où il en est se déduit.
- L'arriéré n'est pas encore une dette nommée avec un créancier : V4-335.
- Le MJ ne peut pas encore écrire à qui sont les murs ; il peut déjà écrire que la terre est à la commune.

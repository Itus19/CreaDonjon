# ☐ V4-288 — Concevoir le logement et le prix des services : loyers, gages, nuitées et récompenses suivent la ville · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Question de l'auteur (30 décembre) : a-t-on une économie des logements, des auberges, des récompenses, des salaires ? Pour les **denrées**, oui : le prix suit la rareté dans chaque ville (V4-84 à 86), les États le règlent (V4-87), il y a un marché noir (V4-88). Pour les **services**, non : le train de vie, la nuitée, les gages d'une personne engagée et les sorts payants sortent d'une table fixe du SRD, la même partout (V4-97, `data/srd/services-2024.json`, seule la taille du lieu compte) ; la récompense d'une quête se négocie (V3.2-116) sans regarder la richesse du lieu ; et aucun loyer, aucun propriétaire, aucun quartier n'a de prix. Or le fil de vie (V4-273) repose là-dessus : qui perd son revenu perd son toit. Une fois le ticket fait, une spec dit comment ces prix sortent de la ville.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). `src/core/economie/` : familles, abondance, prix par rareté, plats et menus, comptoir et négoce, mémoire des prix, connaisseurs, marché noir, politiques. `src/core/rules/trainDeVie.ts`, `gages.ts`, `sortsPayants.ts` (V4-97). Le prix d'un échange vient des règles et du wiki (V3.2-9) ; les menus tirés à la demande (V4-80) ; la condition matérielle d'une personne (V4-221) ; les quartiers d'une ville (`worldgen/ville/quartiers.ts`) ; la monnaie et la dette (V4-48) ; la richesse de chaque ville dans l'histoire (V3.2-190).

**À concevoir.**
- **Un seul facteur de ville pour les services**, comme celui des denrées : le prix de base reste celui des règles (SRD ou ruleset de l'auteur), multiplié par un facteur borné, lu sur la richesse de la ville, sa taille, l'abondance des vivres, la saison (foire, pèlerinage : V4-215), une crise en cours, et le quartier. Il vaut pour la nuitée, le repas servi, le train de vie, le bain, l'écurie, le passage.
- **Les gages et les salaires** : ce que gagne une personne à la journée ici, d'après le lien de travail (V4-281), la rareté des bras (après une peste, les gages montent), la guilde, la loi. C'est le même chiffre pour la personne engagée par le personnage, pour le personnage qui travaille, et pour la condition des PNJ.
- **Le logement** : qui possède les murs (V4-281), le loyer par quartier, loger chez l'habitant, la maison de la guilde ou du temple, dormir dehors et ce que la loi en dit ; ce qui arrive quand on ne paie plus ; acheter ou louer une maison pour le personnage.
- **Les récompenses** : ce qu'un commanditaire peut offrir d'après sa bourse et sa condition, et non une somme hors sol ; la négociation existante garde la main sur le reste.
- **Garde-fous** : rien de stocké (un prix se calcule à la lecture, ADR 0186) ; les prix écrits à la main par le MJ gagnent ; les facteurs restent bornés pour que les règles de D&D tiennent (une épée ne coûte pas dix fois plus cher qu'au Manuel).

**À lire.** Allen (salaires réels et paniers de vie en Europe et en Asie avant 1800 : la meilleure base pour le rapport entre gages et prix) ; Braudel ; les séries de prix de Beveridge. **Jeux** : Kingdom Come Deliverance, Mount and Blade, Songs of Syx.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). L'inventaire d'abord. Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal. Chaque effet porte sa source vérifiée ou « choix maison » ; les références sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16). Les contenus durs suivent les réglages de la partie.

**À rendre.** Une section de spec, le catalogue fermé, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (numéros libres à ce moment-là ; ils attendent le banc V4-262).

**Critères d'acceptation**
- [x] Une nuitée, un repas et une journée de gages n'ont pas le même prix dans une ville riche et une ville ruinée, dans des bornes écrites.
- [x] Le gage d'une personne engagée, le gain du personnage qui travaille et la condition d'un PNJ sortent du même chiffre.
- [x] Un loyer existe par quartier, et ne plus le payer a une suite que V4-273 peut lire.
- [x] Les denrées, le train de vie et la négociation existants sont repris, pas doublés.
- [x] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-281. À lire avec V4-273.

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/societes.md` §10 : un facteur des services borné de 0,6 à 2, produit de cinq termes (richesse, taille, vivres amortis, affluence, quartier), et la table de ce que chaque service lit ; les objets et les sorts payants n'en dépendent pas.
- Le gage du jour : un seul chiffre pour la personne engagée, le personnage qui travaille et la condition d'un PNJ ; le rapport de vie, seule porte par laquelle les prix atteignent la condition des gens.
- Le logement : à qui sont les murs (six crans déduits), sept toits, le loyer par quartier retiré du train de vie, les quatre marches de qui ne paie plus, le prix d'achat.
- Le plafond d'une récompense d'après la bourse de qui l'offre ; deux villes avec les mêmes services, chiffrées.
- ADR 0208 (proposée). Le code : V4-349, V4-350, V4-351.
- **Sources.** Allen 2001 relu ce jour par ses résumés (on en prend l'idée du rapport, pas les chiffres). Braudel, Beveridge et les jeux : de mémoire. Toutes les bornes et les parts sont des choix maison.
- **Limites dites.** Rien n'est codé ni mesuré ; les bornes sont à vérifier en partie réelle. Tenir, louer et entretenir un bien : V4-292.

# ☑ V4-335 — Le crédit entre les gens : prêter, emprunter, le gage, et qui ne rend pas (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une règle pour le prêt entre deux personnes, personnage compris (`specs/societes.md` §5.8).

**Lignes directrices** (Fable, 30 décembre).
1. `statutDeLUsure(ville)` en quatre crans, lu sur le jugement de la pratique `usury` ; le cran `reserved` nomme le groupe à qui le prêt revient.
2. Le prêt : créancier (les quatre de `CREANCIERS`), poids, sûreté (`pledge`, `surety`, `word`), terme. L'intérêt vient d'une table par créancier et par statut.
3. Qui ne rend pas : gage perdu, caution, saisie par qui juge, servitude pour dettes là où la loi l'admet, sinon fuite et marque.
4. Le personnage emprunte et prête par les mêmes fonctions ; seuls **ses** prêts sont gardés, avec sa partie. Dire où (un champ de l'état de partie existant) et **s'arrêter pour demander** si cela exige un changement de schéma.
5. « Ce que tu dois » (V3.2-11) devient un prêt de créancier `person`, sûreté `word`, sans perdre l'existant.

**Critères d'acceptation**
- [x] Dans une ville où l'usure est `forbidden`, aucun prêt à intérêt ne s'offre au grand jour.
- [x] Un prêt non rendu suit l'ordre de la spec, pour le personnage comme pour un PNJ.
- [x] Aucun intérêt ne vient d'un modèle.

**Dépend de.** V4-332 ; V4-270 (le jugement des pratiques).

**Ce qui a été fait** (31 décembre 2026).

Aucune migration : les prêts du personnage vivent dans l'état de la scène (champ facultatif `credits`), comme ses devoirs et son travail, et « Annuler ce tour » les défait. On ne prête que là où le réglage « Le travail » est `vivant` ; au réglage `simple`, dix graines donnent la même histoire.

- **La règle** (`worldgen/credit.ts`) : `statutDeLUsure` en quatre crans, la table des taux, et `quiNeRendPas`, l'ordre fixe. Mesuré sur 681 villes d'un grand monde : 196 où l'usure est ouverte, 459 où elle est mal vue, 24 où elle est réservée, 2 où elle est défendue.
- **Les PNJ** (`condition.ts`) : une dette a une sûreté ; qui doit beaucoup et n'a plus rien passe par `quiNeRendPas`. Éviter un créancier rapproche du départ ; risquer l'asservissement, de se vendre. La plume du MJ le lit.
- **Le personnage** (`rules/credit.ts`, `services/credit.ts`) : il demande qui prête, emprunte sur un gage, une caution ou sa parole, rend en une ou plusieurs fois, et prête à quelqu'un de présent. Le prix se dit avant. Au terme : le gage est perdu, la caution paie et lui en veut, la bourse puis les bêtes sont saisies, il sert son créancier là où la loi l'admet, sinon la ville retient qu'il ne rend pas.
- **L'écran** : la carte « Ce que tu dois », avec `CarteAGestes` : prêts, ardoises de V3.2-11, ce qu'on doit au personnage. Pas d'esquisse : la forme existait.

**Choix maison.** Un cinquième par an chez un marchand là où l'usure est ouverte, trois dixièmes où elle est mal vue ou réservée, un dixième à la guilde et au temple, la moitié en cachette ; trente ou cent vingt jours de vie modeste au plus ; la moitié de la valeur d'un gage ; une saison ou un an ; prévenu sept jours avant ; deux jours loin de son créancier et l'on est en fuite. Tous sont à régler au jeu.

**Limites.** Un PNJ qui ne rend pas au personnage l'évite dans le récit, sans quitter la ville pour de bon. Le personnage ne peut pas prêter contre un gage. La mise en gage passe par le nom de l'objet dans la phrase, sans bouton. Pas encore joué dans une vraie partie.

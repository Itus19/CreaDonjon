# 0208 — Les services suivent la ville : un facteur borné, un gage unique, sept toits

**Date :** 2026-12-30
**Statut :** proposée (V4-288). Prolonge les ADR 0186 et 0203.

## Contexte

Le prix d'une denrée suit la ville (0,5 à 3 fois le prix des règles). Le prix d'un service sort de la table des règles, identique partout : nuitée, repas servi, train de vie, gages. Aucun loyer n'existe, et la récompense d'une quête ne regarde pas la bourse de qui l'offre. Le fil de vie (V4-273) a besoin de savoir qui perd son toit.

## Options

- **Un prix par service et par ville, gardé** : contraire à l'ADR 0186 (un prix se calcule à la lecture).
- **Appliquer le facteur des denrées aux services** : trop large, les prix de D&D ne tiendraient plus.
- **Un facteur propre, plus serré** (retenue), et un gage unique.

## Décision

1. **`facteurDesServices`**, de 0,6 à 2, produit de cinq termes bornés (richesse, taille, vivres amortis, affluence, quartier) ; chaque service lit les termes qui le concernent. Les sorts payants et les objets n'en dépendent pas.
2. **`gageDuJour`** : un seul chiffre par ville pour la personne engagée, le personnage qui travaille et la condition d'un PNJ.
3. **Le rapport de vie** (gage non qualifié sur coût d'une journée pauvre) est la seule porte par laquelle les prix atteignent la condition des gens.
4. **À qui sont les murs** (`landlord`, six crans) se déduit ; **sept toits**, fermés. Le loyer se retire du train de vie, comme la nuit d'auberge aujourd'hui.
5. **Qui ne paie plus** suit un ordre fixe en quatre marches, lu par le fil de vie.
6. **Une récompense est plafonnée par la bourse de qui l'offre** ; au-delà, elle est promise et non payée.
7. **Rien n'est gardé** hors le logis et le dû du personnage ; le prix écrit par le MJ l'emporte. Aucune couche nouvelle ; réglage de monde `services` (`simple` par défaut).

## Conséquences

- Les prix affichés changent d'une ville à l'autre en réglage `vivants` ; les bornes sont à vérifier au banc sur des parties réelles.
- `condition.ts` gagne une lecture (le toit), déduite.
- Le code : V4-349 à V4-351.

# Le banc de combats des règles sans classes

31 décembre 2026, V5-24. À refaire : `npm run banc:combats` (une seconde, sans base, graine fixe 24, mille combats par case).

## En bref

- **Les chiffres de `specs/regles-sans-classes.md` §6 sont gardés** : `10 + 6 × Vigueur` points de vie, et la CA `10 + armure + moitié de la meilleure défense`.
- Entre égaux, en armes et dans l'armure de son niveau, **45 à 59 % des coups touchent**, et un duel dure **4 à 6 rounds**.
- **Sans armure, le critère ne tient pas** : un·e mage est touché·e par son égal·e 64 % du temps au niveau 3, 96 % au niveau 12. C'est à la magie de protection de combler l'écart, pas à la formule.

## Ce que le banc mesure, et ce qu'il ignore

Les nombres viennent de la vraie fiche et des vrais blocs du SRD 5.2.1. Il n'y a ni déplacement, ni états, ni tactique, ni technique au-delà du nombre d'attaques (deux au niveau 7 de l'arme, trois au 13, quatre au 18 : les deux derniers sont une hypothèse du banc). Un sort y vaut 2d6 par point, à la moitié du plafond. Les victoires contre les dragons sont donc des ordres de grandeur.

## Entre égaux (chacun contre son double)

| Personnage | Arme ou magie | PV | CA | Attaque | Touche | Rounds |
|---|---|---|---|---|---|---|
| Débutante (cuir) | 3 | 22 | 12 | +3 | 59 % | 6 |
| Soldat (chemise de mailles, bouclier) | 7 | 40 | 18 | +7 | 50 % | 5 |
| Maîtresse d'armes (harnois) | 12 | 64 | 24 | +12 | 46 % | 5 |
| Championne (harnois, bouclier) | 16 | 82 | 28 | +16 | 45 % | 5 |
| Légende (harnois, bouclier) | 20 | 100 | 30 | +20 | 55 % | 4 |
| Mage débutant·e (robe) | 3 | 22 | 11 | +3 | 64 % | 4 |
| Mage (robe) | 7 | 34 | 12 | +7 | 80 % | 2 |
| Archimage (robe) | 12 | 52 | 14 | +12 | 96 % | 2 |

## Contre les blocs du SRD (victoires · le personnage touche / est touché · rounds)

| Personnage | Bandit (11 PV, CA 12) | Ogre (68 PV, CA 11) | Hill Giant (105 PV, CA 13) | Young Red Dragon (178 PV, CA 18) | Adult Red Dragon (256 PV, CA 19) | Ancient Red Dragon (507 PV, CA 22) |
|---|---|---|---|---|---|---|
| Débutante | 85 % · 59 % / 60 % · 4 | 0 % · 66 % / 77 % · 2 | 0 % · 54 % / 83 % · 1 | 0 % · 29 % / 86 % · 1 | 0 % · 25 % / — · 1 | 0 % · 11 % / — · 1 |
| Soldat | 100 % · 80 % / 32 % · 1 | 57 % · 85 % / 46 % · 6 | 0 % · 75 % / 56 % · 2 | 0 % · 51 % / 66 % · 1 | 0 % · 48 % / 83 % · 1 | 0 % · 30 % / 100 % · 1 |
| Maîtresse d'armes | 100 % · 95 % / 4 % · 1 | 100 % · 95 % / 15 % · 4 | 71 % · 95 % / 25 % · 5 | 0 % · 76 % / 35 % · 3 | 0 % · 69 % / 56 % · 2 | 0 % · 54 % / 73 % · 1 |
| Championne | 100 % · 96 % / 4 % · 1 | 100 % · 95 % / 4 % · 3 | 100 % · 95 % / 5 % · 4 | 27 % · 95 % / 16 % · 4 | 0 % · 90 % / 36 % · 3 | 0 % · 76 % / 52 % · 2 |
| Légende | 100 % · 95 % / 3 % · 1 | 100 % · 96 % / 5 % · 2 | 100 % · 95 % / 5 % · 3 | 93 % · 95 % / 5 % · 4 | 23 % · 95 % / 24 % · 4 | 0 % · 95 % / 40 % · 2 |
| Mage débutant·e | 90 % · 60 % / 65 % · 3 | 0 % · 64 % / 80 % · 2 | 0 % · 58 % / 91 % · 1 | 0 % · 31 % / 100 % · 1 | 0 % · 25 % / — · 1 | 0 % · 9 % / — · 1 |
| Mage | 100 % · 79 % / 59 % · 1 | 52 % · 86 % / 75 % · 3 | 0 % · 76 % / 84 % · 1 | 0 % · 52 % / 95 % · 1 | 0 % · 46 % / 95 % · 1 | 0 % · 29 % / — · 1 |
| Archimage | 100 % · 95 % / 56 % · 1 | 100 % · 94 % / 63 % · 2 | 33 % · 95 % / 74 % · 2 | 0 % · 75 % / 86 % · 2 | 0 % · 71 % / 97 % · 1 | 0 % · 54 % / 98 % · 1 |

## La part de coups qui touchent, entre égaux, par tenue

| Tenue | 3 | 5 | 7 | 8 | 10 | 12 | 14 | 16 | 18 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|
| cuir | 60 % | 65 % | 70 % | 70 % | 75 % | 80 % | 85 % | 90 % | 95 % | 95 % |
| chemise de mailles, bouclier | — | 45 % | 50 % | 50 % | 55 % | 60 % | 65 % | 69 % | 75 % | 80 % |
| harnois | — | — | — | 35 % | 40 % | 45 % | 50 % | 54 % | 60 % | 65 % |
| harnois, bouclier | — | — | — | 25 % | 30 % | 35 % | 40 % | 45 % | 51 % | 55 % |

## Les points de vie : rounds entre égaux, puis victoires contre l'ogre et le géant des collines

| Personnage | 10 + 4 × Vigueur | 10 + 5 × Vigueur | 10 + 6 × Vigueur | 10 + 8 × Vigueur |
|---|---|---|---|---|
| Débutante | 4 · 0 % · 0 % | 5 · 0 % · 0 % | 6 · 0 % · 0 % | 6 · 0 % · 0 % |
| Soldat | 4 · 38 % · 0 % | 5 · 47 % · 0 % | 5 · 57 % · 0 % | 7 · 76 % · 0 % |
| Maîtresse d'armes | 4 · 99 % · 51 % | 5 · 100 % · 61 % | 5 · 100 % · 71 % | 7 · 100 % · 86 % |
| Championne | 4 · 100 % · 97 % | 4 · 100 % · 99 % | 5 · 100 % · 100 % | 7 · 100 % · 100 % |
| Légende | 3 · 100 % · 100 % | 3 · 100 % · 100 % | 4 · 100 % · 100 % | 5 · 100 % · 100 % |

## Un mage protégé par un sort (CA 13 + moitié de la meilleure de Réflexes et de l'intention)

| Personnage | CA | Touché par son égal·e |
|---|---|---|
| Mage débutant·e | 14 | 49 % |
| Mage | 16 | 60 % |
| Archimage | 19 | 71 % |

## Lecture

1. **La CA suit l'attaque à moitié**, donc une tenue donnée finit toujours par céder : le cuir sort des 60 % au niveau 5, la chemise de mailles et le bouclier au niveau 14, le harnois au niveau 20. On change d'armure en montant, comme voulu.
2. **Harnois et bouclier dès le niveau 8** : 25 à 35 % jusqu'au niveau 12. Deux personnes ainsi protégées se battent longtemps. Rien à corriger pour l'instant ; si c'est lent en jeu, repousser l'armure lourde du palier 8 au palier 10.
3. **Les points de vie.** À 4 par niveau, l'ogre bat le soldat trois fois sur cinq ; à 8, un duel dure 7 rounds. À 6, l'ogre est un pari pour le soldat (57 %) et une formalité pour la maîtresse d'armes : c'est la courbe cherchée.
4. **La magie frappe fort** : un duel de mages dure 2 rounds. La réserve de points est ce qui la borne ; à revoir avec V5-30 et V5-31.

## Proposé à l'auteur

Un sort de protection qui donne une base de 13 et compte **son intention parmi les défenses** : le dernier tableau le montre, le ou la mage revient à 49 % au niveau 3 et 60 % au niveau 7, et reste fragile (71 %) au niveau 12. **Accepté par l'auteur le 1er janvier 2027** : pouvoir `armor` (V5-31).

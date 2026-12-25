# 0185 — Les prix d'ici pour qui ne voit pas la carte du monde

**Date :** 2026-12-25
**Statut :** acceptée le 25 décembre 2026 : l'auteur a choisi « Calculer côté portail » (V4-85, PR #489). Précise la règle absolue 2 et l'ADR 0150.

## Contexte

Le prix d'une offre suit l'abondance de sa famille dans la ville (ADR 0150). Le calcul lit la carte du monde, réservée au MJ : une joueuse à la table et un lien de partage voyaient donc les prix de base, pas ceux de leur ville.

## Options

- **A — Calculer côté portail**, avec la clé service. Toujours à jour, sans migration. Retenu.
- **B — Une fonction SQL `security definer`.** Refusé : l'abondance se calcule en TypeScript dans le noyau, il faudrait l'écrire deux fois.
- **C — Une copie des prix, lisible par la table.** Refusé : une valeur dérivée stockée (règle 16), à refaire à chaque changement du monde.

## Décision

1. Le calcul vit dans `publicShare.ts`, seul fichier admis à construire ce client : l'ESLint ne change pas.
2. Le droit passe d'abord. Le lieu est relu avec le client de la personne, sous sa RLS, et le monde vient de cette ligne, jamais d'un paramètre. Pour un lien de partage, le jeton est déjà vérifié et la page est publique.
3. Seules les offres sortent. Ni la carte, ni le nom d'une ville, ni le niveau d'une denrée, ni la raison d'un écart.
4. Sans clé service (l'app installée sur un poste, V4-4), le calcul se fait avec les droits de l'appelant : le MJ garde les prix de la ville, les autres voient les prix de base.

## Conséquences

- Une joueuse peut déduire d'un prix élevé qu'une denrée manque : c'est voulu, son personnage le voit aussi.
- `price_list` passe dans la catégorie « résolu côté serveur » de `publicShare.blockCoverage.test.ts`.
- Des tests d'intégration le prouvent : une joueuse lit les prix de la ville sans pouvoir lire la carte du monde, et un compte d'un autre monde n'obtient rien.

# 0233 — La base du poste se met à niveau seule, copiée avant

**Date :** 2027-01-01
**Statut :** acceptée (V5-70). Suit l'ADR 0232.

## Contexte

En ligne, l'auteur applique chaque migration à la main. Sur un poste, personne ne le fera, et la base contient des parties qui n'existent nulle part ailleurs.

## Options

- **`pg_dump` avant chaque mise à jour** : un programme de plus, et un retour qui rejoue tout.
- **Une copie des fichiers, base arrêtée** : plus lourde sur le disque, mais le retour est à l'identique.

## Décision

La copie des fichiers. Au démarrage, avant que rien ne lise la base, l'app compare les migrations livrées au registre `poste.migrations` et passe celles qui manquent, chacune dans sa transaction. Les deux dernières copies restent dans `base/copies`.

- Une migration échoue : la copie reprend la place, la base n'est pas ouverte, le reste de l'app continue.
- La base a reçu une migration que l'app ne connaît pas : elle vient d'une version plus récente, et n'est pas ouverte.
- Pas assez de place sur le disque pour la copie : rien n'est touché.

## Conséquences

- La règle 14 protège aussi les postes : une migration déjà livrée, modifiée ensuite, ne se rejouerait pas chez eux.
- Une migration doit passer sans les privilèges propres à Supabase hébergé (règle 24). L'essai Windows les passe toutes à chaque PR qui touche au poste.
- Deux copies prennent deux fois la taille de la base (une centaine de Mo avec les règles).
